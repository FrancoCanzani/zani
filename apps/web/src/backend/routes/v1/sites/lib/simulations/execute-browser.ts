import { eq } from "drizzle-orm"
import { launch, type Page } from "@cloudflare/playwright"
import {
  type ScenarioAction,
  type ScenarioDefinition,
  type SimulationDiagnostic,
} from "@zani-analytics/playground"

import { site, siteSimulation } from "../../../../../db/schema"
import type { createDb } from "../../../../../lib/db"

import { buildSimulationResult } from "./results"
import { resolveScenarioUrl } from "./url"

type Db = ReturnType<typeof createDb>
type SiteRow = typeof site.$inferSelect
type SimulationRow = typeof siteSimulation.$inferSelect

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function actionLabel(action: ScenarioAction): string {
  switch (action.type) {
    case "goto":
      return `Open ${action.path}`
    case "click":
      return `Click ${action.selector}`
    case "click_text":
      return `Click “${action.text}”`
    case "wait":
      return `Wait ${action.ms}ms`
    case "track":
      return `Track ${action.name}`
    case "fill":
      return `Fill ${action.selector}`
    case "submit":
      return `Submit ${action.selector}`
    case "server_event":
      return `Server event ${action.path}`
    case "http_get":
      return `GET ${action.path}`
    case "expect_status":
      return `Expect HTTP ${action.status}`
    case "abandon":
      return "Abandon"
    default: {
      const exhaustive: never = action
      return exhaustive
    }
  }
}

async function isStopped(db: Db, simulationId: string) {
  const [row] = await db
    .select({ status: siteSimulation.status })
    .from(siteSimulation)
    .where(eq(siteSimulation.id, simulationId))
    .limit(1)
  return row?.status === "stopped"
}

async function updateProgress(
  db: Db,
  simulationId: string,
  patch: {
    status?: string
    currentAction?: string
    pagesVisited?: string[]
    eventsGenerated?: number
    errors?: string[]
    diagnostics?: SimulationDiagnostic[]
    resultJson?: string
    startedAt?: number
    completedAt?: number
  }
) {
  await db
    .update(siteSimulation)
    .set({
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.currentAction !== undefined
        ? { currentAction: patch.currentAction }
        : {}),
      ...(patch.pagesVisited !== undefined
        ? { pagesVisited: JSON.stringify(patch.pagesVisited) }
        : {}),
      ...(patch.eventsGenerated !== undefined
        ? { eventsGenerated: patch.eventsGenerated }
        : {}),
      ...(patch.errors !== undefined
        ? { errorsJson: JSON.stringify(patch.errors) }
        : {}),
      ...(patch.diagnostics !== undefined
        ? { diagnosticsJson: JSON.stringify(patch.diagnostics) }
        : {}),
      ...(patch.resultJson !== undefined ? { resultJson: patch.resultJson } : {}),
      ...(patch.startedAt !== undefined ? { startedAt: patch.startedAt } : {}),
      ...(patch.completedAt !== undefined
        ? { completedAt: patch.completedAt }
        : {}),
    })
    .where(eq(siteSimulation.id, simulationId))
}

async function injectSimulationId(
  page: Page,
  pattern: string,
  simulationId: string,
  rewriteUrl?: string
) {
  await page.route(pattern, async (route) => {
    const request = route.request()
    if (request.method() !== "POST") {
      if (rewriteUrl) {
        await route.continue({
          url: rewriteUrl,
          method: request.method(),
          headers: request.headers(),
          postData: request.postData() ?? undefined,
        })
        return
      }
      await route.continue()
      return
    }

    let postData = request.postData() ?? undefined
    try {
      const body = JSON.parse(postData || "{}") as Record<string, unknown>
      body.simulationId = simulationId
      postData = JSON.stringify(body)
    } catch {
      // Keep original body if it is not JSON.
    }

    await route.continue({
      ...(rewriteUrl ? { url: rewriteUrl } : {}),
      method: request.method(),
      headers: {
        ...request.headers(),
        "content-type": "application/json",
      },
      postData,
    })
  })
}

async function prepareCollectRouting(
  page: Page,
  simulationId: string,
  collectRewrite?: string
) {
  await injectSimulationId(
    page,
    "**/api/v1/collect**",
    simulationId,
    collectRewrite
  )
  const recordingsRewrite = collectRewrite
    ? collectRewrite.replace(/\/api\/v1\/collect\/?$/, "/api/v1/recordings")
    : undefined
  await injectSimulationId(
    page,
    "**/api/v1/recordings**",
    simulationId,
    recordingsRewrite
  )
}

async function ensureSdk(page: Page, writeKey: string | null, apiOrigin: string) {
  if (!writeKey) {
    return page.evaluate(() => Boolean((window as { zani?: unknown }).zani))
  }
  await page.evaluate(
    ({ key, scriptSrc }) => {
      if ((window as { zani?: unknown }).zani) return
      if (document.querySelector('script[data-zani-sdk="1"]')) return
      const script = document.createElement("script")
      script.defer = true
      script.src = scriptSrc
      script.dataset.key = key
      script.dataset.zaniSdk = "1"
      script.dataset.interactions = "all"
      script.dataset.replay = "true"
      document.documentElement.appendChild(script)
    },
    { key: writeKey, scriptSrc: `${apiOrigin}/script.js` }
  )
  try {
    await page.waitForFunction(
      () => Boolean((window as { zani?: unknown }).zani),
      { timeout: 5_000 }
    )
    return true
  } catch {
    return false
  }
}

async function flushClientTelemetry(page: Page) {
  try {
    await page.evaluate(async () => {
      const api = (
        window as {
          zani?: {
            stopRecording?: () => void
          }
        }
      ).zani
      api?.stopRecording?.()
      // Let the SDK's queued chunk + finalize POSTs leave the page.
      await new Promise((resolve) => setTimeout(resolve, 1_200))
    })
  } catch {
    // Page may already be navigating or closed.
  }
}

async function identifyBrowserAgent(page: Page, taskId: string) {
  await page.evaluate(
    ({ taskId: id }) => {
      const api = (
        window as {
          zani?: {
            agent?: {
              identify?: (input: Record<string, string>) => void
            }
          }
        }
      ).zani
      api?.agent?.identify?.({
        provider: "simulated:playground",
        agent: "zani-browser-agent",
        runtime: "browser",
        taskId: id,
      })
    },
    { taskId }
  )
}

async function trackEvent(page: Page, name: string) {
  await page.evaluate(
    ({ eventName }) => {
      const api = (window as { zani?: { track?: (name: string) => void } }).zani
      api?.track?.(eventName)
    },
    { eventName: name }
  )
}

function mergeResultJson(
  existing: string | undefined,
  patch: { liveViewUrl?: string | null; steps?: string[] }
): string {
  let base: Record<string, unknown> = {}
  if (existing) {
    try {
      const parsed = JSON.parse(existing) as unknown
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        base = parsed as Record<string, unknown>
      }
    } catch {
      base = {}
    }
  }
  if (patch.liveViewUrl) base.liveViewUrl = patch.liveViewUrl
  else if (patch.liveViewUrl === null) delete base.liveViewUrl
  if (patch.steps) base.steps = patch.steps
  return JSON.stringify(base)
}

export async function executeBrowserSimulation(
  db: Db,
  env: Env,
  matched: SiteRow,
  simulation: SimulationRow,
  scenario: ScenarioDefinition,
  input: {
    baseUrl: string
    apiOrigin: string
    writeKey: string | null
  }
) {
  const pagesVisited: string[] = []
  const errors: string[] = []
  const diagnostics: SimulationDiagnostic[] = []
  let eventsGenerated = 0
  let collectRejected = 0
  let liveViewUrl: string | null = null
  let stopped = false
  const steps: string[] = []

  const origin = input.baseUrl.replace(/\/$/, "")
  const baseOrigin = new URL(origin).origin
  const collectRewrite =
    baseOrigin === input.apiOrigin
      ? undefined
      : `${input.apiOrigin}/api/v1/collect`

  await updateProgress(db, simulation.id, {
    status: "running",
    startedAt: Date.now(),
    currentAction: "Launching browser",
  })

  const browser = await launch(env.BROWSER, {
    keep_alive: 600_000,
  })

  try {
    try {
      const live = await env.BROWSER.getLiveView(browser.sessionId(), {
        mode: "tab",
        expiresInMs: 3_600_000,
        guardrails: { mode: "readonly" },
      })
      liveViewUrl = live.devtoolsFrontendUrl
      steps.push("Live View ready")
      await updateProgress(db, simulation.id, {
        currentAction: "Live View ready",
        resultJson: mergeResultJson(undefined, { liveViewUrl, steps }),
        diagnostics: [
          {
            stage: "scenario_execution",
            level: "info",
            message: "Browser Run Live View available",
            at: Date.now(),
          },
        ],
      })
    } catch (error) {
      diagnostics.push({
        stage: "scenario_execution",
        level: "warning",
        message:
          error instanceof Error
            ? `Live View unavailable: ${error.message}`
            : "Live View unavailable",
        at: Date.now(),
      })
    }

    const context = await browser.newContext({
      userAgent:
        scenario.mode === "browser_agent"
          ? "ZaniPlaygroundAgent/1.0"
          : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    })
    const page = await context.newPage()
    await prepareCollectRouting(page, simulation.id, collectRewrite)

    page.on("request", (request) => {
      if (
        request.url().includes("/api/v1/collect") &&
        request.method() === "POST"
      ) {
        eventsGenerated += 1
      }
    })
    page.on("response", (response) => {
      if (
        response.url().includes("/api/v1/collect") &&
        response.request().method() === "POST" &&
        response.status() >= 400
      ) {
        collectRejected += 1
        diagnostics.push({
          stage: "event_collection",
          level: "error",
          message: `Collect rejected with HTTP ${response.status()}`,
          at: Date.now(),
        })
      }
    })

    for (let run = 1; run <= simulation.runs; run += 1) {
      if (await isStopped(db, simulation.id)) {
        stopped = true
        break
      }
      const taskId = `playground_${simulation.id.slice(0, 8)}_r${run}`

      for (const action of scenario.actions) {
        if (await isStopped(db, simulation.id)) {
          stopped = true
          break
        }

        const label =
          simulation.runs > 1
            ? `Run ${run} · ${actionLabel(action)}`
            : actionLabel(action)
        steps.push(label)
        await updateProgress(db, simulation.id, {
          currentAction: label,
          pagesVisited,
          eventsGenerated,
          errors,
          diagnostics,
          resultJson: mergeResultJson(undefined, { liveViewUrl, steps }),
        })

        try {
          switch (action.type) {
            case "goto": {
              if (pagesVisited.length > 0) {
                await flushClientTelemetry(page)
              }
              const url = resolveScenarioUrl(origin, action.path)
              if (input.writeKey) {
                url.searchParams.set("zani_key", input.writeKey)
              }
              await page.goto(url.toString(), { waitUntil: "domcontentloaded" })
              pagesVisited.push(action.path)
              const ready = await ensureSdk(page, input.writeKey, input.apiOrigin)
              if (!ready) {
                diagnostics.push({
                  stage: "sdk_initialization",
                  level: "warning",
                  message: `Zani SDK not detected on ${action.path}`,
                  at: Date.now(),
                })
              }
              if (scenario.mode === "browser_agent" && ready) {
                await identifyBrowserAgent(page, taskId)
                await sleep(150)
              }
              // Give rrweb a moment to emit the initial full snapshot.
              await sleep(250)
              // Drive scroll so playground runs also seed scroll heatmaps.
              await page.mouse.wheel(0, 900).catch(() => {})
              await sleep(200)
              break
            }
            case "click":
              await page.click(action.selector, { timeout: 5_000 })
              await sleep(200)
              break
            case "click_text":
              await page
                .getByText(action.text, { exact: false })
                .first()
                .click({ timeout: 5_000 })
              await sleep(200)
              break
            case "wait":
              await sleep(action.ms)
              break
            case "track":
              await trackEvent(page, action.name)
              if (action.path) pagesVisited.push(action.path)
              break
            case "fill":
              await page.fill(action.selector, action.value, { timeout: 5_000 })
              break
            case "submit":
              await page.locator(action.selector).press("Enter")
              await sleep(200)
              break
            case "abandon":
              diagnostics.push({
                stage: "scenario_execution",
                level: "info",
                message: action.note || "abandoned",
                at: Date.now(),
              })
              break
            case "server_event":
            case "http_get":
            case "expect_status":
              errors.push(`unsupported browser action: ${action.type}`)
              diagnostics.push({
                stage: "scenario_execution",
                level: "error",
                message: `unsupported browser action: ${action.type}`,
                at: Date.now(),
              })
              break
            default: {
              const exhaustive: never = action
              return exhaustive
            }
          }
        } catch (error) {
          const message =
            error instanceof Error
              ? `${actionLabel(action)}: ${error.message}`
              : `${actionLabel(action)} failed`
          errors.push(message)
          diagnostics.push({
            stage:
              action.type === "goto"
                ? "browser_navigation"
                : "browser_interaction",
            level: "error",
            message,
            at: Date.now(),
          })
        }

        if (simulation.speedMs > 0) await sleep(simulation.speedMs)
      }
      if (stopped) break
      await flushClientTelemetry(page)
    }

    if (eventsGenerated === 0) {
      diagnostics.push({
        stage: "event_collection",
        level: "error",
        message: "No collect requests observed from the browser",
        at: Date.now(),
      })
    }
    if (collectRejected > 0) {
      diagnostics.push({
        stage: "event_collection",
        level: "warning",
        message: `${collectRejected} collect response(s) were rejected`,
        at: Date.now(),
      })
    }

    await flushClientTelemetry(page)
    await context.close().catch(() => {})

    const result = await buildSimulationResult(
      db,
      matched.id,
      simulation.id,
      scenario.id,
      errors,
      diagnostics
    )
    await updateProgress(db, simulation.id, {
      status: stopped ? "stopped" : errors.length > 0 ? "failed" : "completed",
      currentAction: stopped ? "Stopped" : "Completed",
      pagesVisited,
      eventsGenerated: result.eventsGenerated,
      errors,
      diagnostics,
      resultJson: JSON.stringify({ ...result, liveViewUrl, steps }),
      completedAt: Date.now(),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "simulation failed"
    errors.push(message)
    diagnostics.push({
      stage: "scenario_execution",
      level: "error",
      message,
      at: Date.now(),
    })
    const result = await buildSimulationResult(
      db,
      matched.id,
      simulation.id,
      scenario.id,
      errors,
      diagnostics
    )
    await updateProgress(db, simulation.id, {
      status: "failed",
      currentAction: "Failed",
      pagesVisited,
      eventsGenerated,
      errors,
      diagnostics,
      resultJson: JSON.stringify({ ...result, liveViewUrl, steps }),
      completedAt: Date.now(),
    })
  } finally {
    await browser.close().catch(() => {})
  }
}
