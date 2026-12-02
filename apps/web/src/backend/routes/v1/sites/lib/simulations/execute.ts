import { and, eq } from "drizzle-orm"

import {
  scenarioById,
  type ScenarioAction,
  type ScenarioDefinition,
  type SimulationDiagnostic,
} from "@zani-analytics/playground"

import { resolveScenarioUrl } from "./url"

import { site, siteSimulation } from "../../../../../db/schema"
import type { createDb } from "../../../../../lib/db"
import { ingestServerEvent } from "../../../collect/lib/ingest-server"
import type { ServerCollectBody } from "../../../collect/lib/server-schema"

import { buildSimulationResult } from "./results"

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
      return `${action.collectType} ${action.path}`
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
    clearRunnerToken?: boolean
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
      ...(patch.clearRunnerToken ? { runnerTokenHash: null } : {}),
    })
    .where(eq(siteSimulation.id, simulationId))
}

function toServerBody(
  action: Extract<ScenarioAction, { type: "server_event" }>,
  simulationId: string,
  run: number
): ServerCollectBody {
  const taskId = action.taskId
    ? `${action.taskId}_${simulationId.slice(0, 8)}_r${run}`
    : undefined
  return {
    type: action.collectType,
    name: action.name,
    page: { path: action.path },
    request: action.userAgent
      ? {
          userAgent: action.userAgent,
          ip: `203.0.113.${(run % 200) + 1}`,
        }
      : {
          userAgent: "ZaniPlayground/1.0",
          ip: `198.51.100.${(run % 200) + 1}`,
        },
    actor: {
      type: action.actorType,
      provider: action.actorProvider
        ? `simulated:${action.actorProvider}`
        : "simulated:playground",
      agent: "zani-playground",
      runtime: "server",
      taskId,
    },
    taskId,
    simulationId,
    properties: {
      simulation: true,
      playground: true,
    },
  }
}

async function runHttpGet(
  baseUrl: string,
  path: string,
  userAgent: string
): Promise<{ status: number; error?: string }> {
  try {
    const url = resolveScenarioUrl(baseUrl, path)
    const response = await fetch(url, {
      method: "GET",
      headers: { "user-agent": userAgent },
      redirect: "manual",
    })
    return { status: response.status }
  } catch (error) {
    return {
      status: 0,
      error: error instanceof Error ? error.message : "http_get failed",
    }
  }
}

export async function executeWorkerSimulation(
  db: Db,
  env: Env,
  matched: SiteRow,
  simulation: SimulationRow,
  scenario: ScenarioDefinition,
  baseUrl: string
) {
  const pagesVisited: string[] = []
  const errors: string[] = []
  const diagnostics: SimulationDiagnostic[] = []
  let eventsGenerated = 0
  let lastStatus = 0

  await updateProgress(db, simulation.id, {
    status: "running",
    startedAt: Date.now(),
    currentAction: "Starting",
  })

  try {
    for (let run = 1; run <= simulation.runs; run += 1) {
      if (await isStopped(db, simulation.id)) {
        const result = await buildSimulationResult(
          db,
          matched.id,
          simulation.id,
          scenario.id,
          errors,
          diagnostics
        )
        await updateProgress(db, simulation.id, {
          status: "stopped",
          currentAction: "Stopped",
          pagesVisited,
          eventsGenerated,
          errors,
          diagnostics,
          resultJson: JSON.stringify(result),
          completedAt: Date.now(),
          clearRunnerToken: true,
        })
        return
      }

      for (const action of scenario.actions) {
        if (await isStopped(db, simulation.id)) break

        const label =
          simulation.runs > 1
            ? `Run ${run} · ${actionLabel(action)}`
            : actionLabel(action)
        await updateProgress(db, simulation.id, {
          currentAction: label,
          pagesVisited,
          eventsGenerated,
          errors,
        })

        switch (action.type) {
          case "wait":
            await sleep(Math.max(0, action.ms))
            break
          case "abandon":
            diagnostics.push({
              stage: "scenario_execution",
              level: "info",
              message: action.note || "abandoned",
              at: Date.now(),
            })
            break
          case "http_get": {
            const result = await runHttpGet(baseUrl, action.path, action.userAgent)
            lastStatus = result.status
            pagesVisited.push(action.path)
            if (result.error) {
              errors.push(result.error)
              diagnostics.push({
                stage: "scenario_execution",
                level: "warning",
                message: result.error,
                at: Date.now(),
              })
            }
            break
          }
          case "expect_status":
            if (lastStatus !== action.status) {
              errors.push(
                `expected status ${action.status}, got ${lastStatus || "none"}`
              )
            }
            break
          case "server_event": {
            if (scenario.mode === "crawler") {
              const probe = await runHttpGet(
                baseUrl,
                action.path,
                action.userAgent || "Mozilla/5.0 (compatible; GPTBot/1.2)"
              )
              lastStatus = probe.status
              if (probe.error) errors.push(`crawl probe: ${probe.error}`)
            }
            const body = toServerBody(action, simulation.id, run)
            const ingested = await ingestServerEvent(db, env, matched, body)
            if (ingested.ok) {
              eventsGenerated += 1
              if (!pagesVisited.includes(ingested.path)) {
                pagesVisited.push(ingested.path)
              }
            } else if (ingested.error === "invalid_event") {
              errors.push(`invalid server event: ${label}`)
              diagnostics.push({
                stage: "event_collection",
                level: "error",
                message: `Rejected during ingestion: ${label}`,
                at: Date.now(),
              })
            }
            break
          }
          case "goto":
          case "click":
          case "click_text":
          case "track":
          case "fill":
          case "submit":
            errors.push(
              `action ${action.type} requires Browser Run (or the local Playwright runner)`
            )
            break
          default: {
            const exhaustive: never = action
            return exhaustive
          }
        }

        if (simulation.speedMs > 0) await sleep(simulation.speedMs)
      }

      // Inner break on stop must not fall through to completed on the last run.
      if (await isStopped(db, simulation.id)) {
        const result = await buildSimulationResult(
          db,
          matched.id,
          simulation.id,
          scenario.id,
          errors,
          diagnostics
        )
        await updateProgress(db, simulation.id, {
          status: "stopped",
          currentAction: "Stopped",
          pagesVisited,
          eventsGenerated,
          errors,
          diagnostics,
          resultJson: JSON.stringify(result),
          completedAt: Date.now(),
          clearRunnerToken: true,
        })
        return
      }
    }

    // Auth failure probe for server mode (does not create events).
    if (scenario.mode === "server") {
      try {
        const origin = new URL(baseUrl).origin
        const response = await fetch(`${origin}/api/v1/collect/server`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-server-key": "invalid-playground-key",
          },
          body: JSON.stringify({
            type: "event",
            name: "probe",
            page: { path: "/playground-auth-probe" },
          }),
        })
        if (response.status !== 401) {
          errors.push(`expected auth failure 401, got ${response.status}`)
          diagnostics.push({
            stage: "authentication",
            level: "warning",
            message: `Auth probe expected 401, got ${response.status}`,
            at: Date.now(),
          })
        } else {
          diagnostics.push({
            stage: "authentication",
            level: "info",
            message: "Invalid server key rejected with 401",
            at: Date.now(),
          })
        }
      } catch (error) {
        errors.push(
          error instanceof Error
            ? `auth probe failed: ${error.message}`
            : "auth probe failed"
        )
      }
    }

    const result = await buildSimulationResult(
      db,
      matched.id,
      simulation.id,
      scenario.id,
      errors,
      diagnostics
    )
    await updateProgress(db, simulation.id, {
      status: errors.some((row) => row.includes("requires the local"))
        ? "failed"
        : "completed",
      currentAction: "Completed",
      pagesVisited,
      eventsGenerated: result.eventsGenerated,
      errors,
      diagnostics,
      resultJson: JSON.stringify(result),
      completedAt: Date.now(),
      clearRunnerToken: true,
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
      diagnostics,
      clearRunnerToken: true,
      errors,
      resultJson: JSON.stringify(result),
      completedAt: Date.now(),
    })
  }
}

export async function loadRunnableScenario(scenarioId: string) {
  return scenarioById(scenarioId) ?? null
}

export async function loadSimulationForSite(
  db: Db,
  siteId: string,
  simulationId: string
) {
  const [row] = await db
    .select()
    .from(siteSimulation)
    .where(
      and(eq(siteSimulation.id, simulationId), eq(siteSimulation.siteId, siteId))
    )
    .limit(1)
  return row ?? null
}
