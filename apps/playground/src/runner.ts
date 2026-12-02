import {
  type ScenarioAction,
  type ScenarioDefinition,
  type SimulationMode,
} from "@zani-analytics/playground"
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

async function injectSimulationId(page: Page, simulationId: string) {
  await page.route("**/api/v1/collect**", async (route) => {
    const request = route.request()
    if (request.method() !== "POST") {
      await route.continue()
      return
    }
    const raw = request.postData() || "{}"
    try {
      const body = JSON.parse(raw) as Record<string, unknown>
      body.simulationId = simulationId
      await route.continue({
        postData: JSON.stringify(body),
        headers: {
          ...request.headers(),
          "content-type": "application/json",
        },
      })
    } catch {
      await route.continue()
    }
  })
}

async function maybeRewriteCollect(page: Page, collectRewrite?: string) {
  if (!collectRewrite) return
  await page.route("**/api/v1/collect", async (route) => {
    const request = route.request()
    await route.continue({
      url: collectRewrite,
      method: request.method(),
      headers: request.headers(),
      postData: request.postData() ?? undefined,
    })
  })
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
  let eventsGenerated = 0
  let stopped = false

  const browser = await chromium.launch({ headless: !input.headed })
  const context = await browser.newContext({
    userAgent:
      claim.simulation.mode === "browser_agent"
        ? "ZaniPlaygroundAgent/1.0"
        : undefined,
  })
  const page = await context.newPage()
  await injectSimulationId(page, input.simulationId)
  await maybeRewriteCollect(page, input.collectRewrite)

  page.on("request", (request) => {
    if (
      request.url().includes("/api/v1/collect") &&
      request.method() === "POST"
    ) {
      eventsGenerated += 1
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
          }
        )
        if (progress.stopped || progress.simulation.status === "stopped") {
          stopped = true
          break
        }

        try {
          switch (action.type) {
            case "goto": {
              const url = new URL(action.path, origin).toString()
              await page.goto(url, { waitUntil: "domcontentloaded" })
              pagesVisited.push(action.path)
              if (claim.simulation.mode === "browser_agent") {
                await identifyBrowserAgent(page, taskId)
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
              errors.push(action.note || "abandoned")
              break
            case "server_event":
            case "http_get":
            case "expect_status":
              errors.push(`unsupported browser action: ${action.type}`)
              break
            default: {
              const exhaustive: never = action
              return exhaustive
            }
          }
        } catch (error) {
          errors.push(
            error instanceof Error
              ? `${actionLabel(action)}: ${error.message}`
              : `${actionLabel(action)} failed`
          )
        }

        if (claim.simulation.speedMs > 0) {
          await page.waitForTimeout(claim.simulation.speedMs)
        }
      }
      if (stopped) break
    }

    await report(input.apiBase, input.simulationId, input.token, {
      status: stopped ? "stopped" : errors.length > 0 ? "failed" : "completed",
      currentAction: stopped ? "stopped" : "completed",
      pagesVisited,
      eventsGenerated,
      errors,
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
        },
        null,
        2
      )
    )
  } finally {
    await context.close()
    await browser.close()
  }
}
