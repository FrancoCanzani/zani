import {
  type ScenarioAction,
  type ScenarioDefinition,
  type SimulationDiagnostic,
  type SimulationMode,
} from "@zani-analytics/playground"

function resolveScenarioUrl(baseUrl: string, path: string): URL {
  const base = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`)
  const relative = path.replace(/^\//, "")
  return new URL(relative, base)
}
import { chromium, type Page } from "playwright"

type RunnerClaim = {
  simulation: {
    id: string
    mode: SimulationMode
    runs: number
    speedMs: number
    status: string
  }
  scenario: ScenarioDefinition
  site: { id: string; domain: string }
}

type ProgressBody = {
  status?: "running" | "completed" | "failed" | "stopped"
  currentAction?: string
  pagesVisited?: string[]
  eventsGenerated?: number
  errors?: string[]
  diagnostics?: SimulationDiagnostic[]
}

function actionLabel(action: ScenarioAction) {
  switch (action.type) {
    case "goto":
      return `goto ${action.path}`
    case "click":
      return `click ${action.selector}`
    case "click_text":
      return `click_text ${action.text}`
    case "wait":
      return `wait ${action.ms}ms`
    case "track":
      return `track ${action.name}`
    case "fill":
      return `fill ${action.selector}`
    case "submit":
      return `submit ${action.selector}`
    case "abandon":
      return "abandon"
    case "server_event":
      return `server_event ${action.path}`
    case "http_get":
      return `http_get ${action.path}`
    case "expect_status":
      return `expect_status ${action.status}`
    default: {
      const exhaustive: never = action
      return exhaustive
    }
  }
}

async function apiFetch(
  apiBase: string,
  path: string,
  token: string,
  init?: RequestInit
) {
  return fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-runner-token": token,
      ...(init?.headers ?? {}),
    },
  })
}

async function report(
  apiBase: string,
  simulationId: string,
  token: string,
  body: ProgressBody
) {
  const response = await apiFetch(
    apiBase,
    `/api/v1/playground/simulations/${simulationId}/progress`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    }
  )
  if (!response.ok) {
    throw new Error(`progress update failed: ${response.status}`)
  }
  return (await response.json()) as {
    stopped?: boolean
    simulation: { status: string; eventsGenerated: number }
  }
}

async function injectSimulationId(
  page: Page,
  pattern: string,
  simulationId: string,
  rewriteUrl?: string
) {
  // One handler per pattern — later Playwright routes shadow earlier ones.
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

async function identifyBrowserAgent(page: Page, taskId: string) {
  await page.evaluate(
    ({ taskId: id }) => {
      const api = (
        window as unknown as {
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
      const api = (
        window as unknown as {
          zani?: { track?: (name: string) => void }
        }
      ).zani
      api?.track?.(eventName)
    },
    { eventName: name }
  )
}

async function sdkPresent(page: Page) {
  return page.evaluate(() => {
    const api = (window as unknown as { zani?: unknown }).zani
    return Boolean(api)
  })
}

async function waitForSdk(page: Page) {
  try {
    await page.waitForFunction(
      () => Boolean((window as unknown as { zani?: unknown }).zani),
      { timeout: 5_000 }
    )
    return true
  } catch {
    return false
  }
}

export async function runBrowserSimulation(input: {
  apiBase: string
  siteId: string
  simulationId: string
  token: string
  baseUrl?: string
  collectRewrite?: string
  headed?: boolean
}) {
  const claimResponse = await apiFetch(
    input.apiBase,
    `/api/v1/playground/simulations/${input.simulationId}/runner`,
    input.token
  )
  if (!claimResponse.ok) {
    throw new Error(`failed to claim simulation: ${claimResponse.status}`)
  }
  const claim = (await claimResponse.json()) as RunnerClaim
  if (claim.site.id !== input.siteId) {
    throw new Error("runner site mismatch")
  }
  if (
    claim.simulation.mode !== "human" &&
    claim.simulation.mode !== "browser_agent"
  ) {
    throw new Error(
      `simulation mode ${claim.simulation.mode} runs on the Worker, not Playwright`
    )
  }

  const origin =
    input.baseUrl?.replace(/\/$/, "") || `https://${claim.site.domain}`
  const pagesVisited: string[] = []
  const errors: string[] = []
  const diagnostics: SimulationDiagnostic[] = []
  let eventsGenerated = 0
  let stopped = false
  let collectRejected = 0

  const browser = await chromium.launch({ headless: !input.headed })
  const context = await browser.newContext({
    // Headless Chromium's default UA classifies as bot; use a stable desktop Chrome UA for humans.
    userAgent:
      claim.simulation.mode === "browser_agent"
        ? "ZaniPlaygroundAgent/1.0"
        : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  })
  const page = await context.newPage()
  await prepareCollectRouting(page, input.simulationId, input.collectRewrite)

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

  try {
    for (let run = 1; run <= claim.simulation.runs; run += 1) {
      const taskId = `playground_${input.simulationId.slice(0, 8)}_r${run}`
      for (const action of claim.scenario.actions) {
        const progress = await report(
          input.apiBase,
          input.simulationId,
          input.token,
          {
            status: "running",
            currentAction: `run ${run}: ${actionLabel(action)}`,
            pagesVisited,
            eventsGenerated,
            errors,
            diagnostics,
          }
        )
        if (progress.stopped || progress.simulation.status === "stopped") {
          stopped = true
          diagnostics.push({
            stage: "scenario_execution",
            level: "info",
            message: "Stop requested; closing browser",
            at: Date.now(),
          })
          break
        }

        try {
          switch (action.type) {
            case "goto": {
              const url = resolveScenarioUrl(origin, action.path).toString()
              await page.goto(url, { waitUntil: "domcontentloaded" })
              pagesVisited.push(action.path)
              const ready = await waitForSdk(page)
              if (!ready) {
                diagnostics.push({
                  stage: "sdk_initialization",
                  level: "warning",
                  message: `Zani SDK not detected on ${action.path}`,
                  at: Date.now(),
                })
              }
              if (claim.simulation.mode === "browser_agent" && ready) {
                await identifyBrowserAgent(page, taskId)
                await page.waitForTimeout(150)
              }
              break
            }
            case "click":
              await page.click(action.selector, { timeout: 5_000 })
              break
            case "click_text":
              await page
                .getByText(action.text, { exact: false })
                .first()
                .click({ timeout: 5_000 })
              break
            case "wait":
              await page.waitForTimeout(action.ms)
              break
            case "track":
              if (!(await sdkPresent(page))) {
                diagnostics.push({
                  stage: "sdk_initialization",
                  level: "error",
                  message: "Cannot track: SDK missing",
                  at: Date.now(),
                })
              }
              await trackEvent(page, action.name)
              if (action.path) pagesVisited.push(action.path)
              break
            case "fill":
              await page.fill(action.selector, action.value, { timeout: 5_000 })
              break
            case "submit":
              await page.locator(action.selector).press("Enter")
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

        if (claim.simulation.speedMs > 0) {
          await page.waitForTimeout(claim.simulation.speedMs)
        }
      }
      if (stopped) break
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

    await report(input.apiBase, input.simulationId, input.token, {
      status: stopped ? "stopped" : errors.length > 0 ? "failed" : "completed",
      currentAction: stopped ? "stopped" : "completed",
      pagesVisited,
      eventsGenerated,
      errors,
      diagnostics,
    })
    console.log(
      JSON.stringify(
        {
          simulationId: input.simulationId,
          status: stopped
            ? "stopped"
            : errors.length > 0
              ? "failed"
              : "completed",
          pagesVisited,
          eventsGenerated,
          errors,
          diagnostics,
        },
        null,
        2
      )
    )
  } finally {
    await context.close().catch(() => {})
    await browser.close().catch(() => {})
  }
}
