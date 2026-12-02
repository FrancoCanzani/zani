import { scenarioById } from "@zani-analytics/playground"
import type { SimulationDiagnostic } from "@zani-analytics/playground"

import type { siteSimulation } from "../../../../../db/schema"

type Row = typeof siteSimulation.$inferSelect

function parseJsonArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === "string")
  } catch {
    return []
  }
}

function parseJsonObject(value: string): Record<string, unknown> | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null
    }
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

function parseDiagnostics(value: string): SimulationDiagnostic[] {
  try {
    const parsed = JSON.parse(value || "[]") as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((row): row is SimulationDiagnostic => {
      if (!row || typeof row !== "object") return false
      const item = row as Record<string, unknown>
      return (
        typeof item.stage === "string" &&
        typeof item.level === "string" &&
        typeof item.message === "string"
      )
    })
  } catch {
    return []
  }
}

export function serializeSimulation(
  row: Row,
  options?: { runnerToken?: string; siteDomain?: string }
) {
  const pending = readPendingScenario(row.resultJson)
  const scenario = pending ?? scenarioById(row.scenarioId)
  const result = parseJsonObject(row.resultJson)
  const resultWithoutScenario =
    result && "scenario" in result
      ? Object.fromEntries(
          Object.entries(result).filter(([key]) => key !== "scenario")
        )
      : result
  return {
    id: row.id,
    siteId: row.siteId,
    siteDomain: options?.siteDomain,
    mode: row.mode,
    scenarioId: row.scenarioId,
    scenarioName: scenario?.name ?? row.scenarioId,
    scenarioDescription: scenario?.description ?? "",
    actions: scenario?.actions ?? [],
    runs: row.runs,
    speedMs: row.speedMs,
    baseUrl: row.baseUrl,
    status: row.status,
    currentAction: row.currentAction,
    pagesVisited: parseJsonArray(row.pagesVisited),
    eventsGenerated: row.eventsGenerated,
    errors: parseJsonArray(row.errorsJson),
    diagnostics: parseDiagnostics(row.diagnosticsJson),
    result: resultWithoutScenario,
    expected: scenario?.expected ?? null,
    actorType:
      typeof result?.actorType === "string" ? result.actorType : null,
    actorProvider:
      typeof result?.actorProvider === "string" ? result.actorProvider : null,
    pageviews:
      typeof result?.pageviews === "number" ? result.pageviews : null,
    journeys: typeof result?.journeys === "number" ? result.journeys : null,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    needsRunner: row.mode === "human" || row.mode === "browser_agent",
    runnerToken: options?.runnerToken,
    runnerClaimed: row.runnerClaimedAt !== null,
    runnerExpiresAt: row.runnerExpiresAt,
  }
}

export function serializeScenario(
  scenario: NonNullable<ReturnType<typeof scenarioById>>
) {
  return {
    id: scenario.id,
    name: scenario.name,
    description: scenario.description,
    mode: scenario.mode,
    initialPath: scenario.initialPath,
    actionCount: scenario.actions.length,
    actions: scenario.actions,
    expected: scenario.expected,
  }
}

export function readPendingScenario(
  resultJson: string
): NonNullable<ReturnType<typeof scenarioById>> | null {
  if (!resultJson) return null
  try {
    const parsed = JSON.parse(resultJson) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null
    }
    const scenario = (parsed as { scenario?: unknown }).scenario
    if (!scenario || typeof scenario !== "object" || Array.isArray(scenario)) {
      return null
    }
    const row = scenario as Record<string, unknown>
    if (
      typeof row.id !== "string" ||
      typeof row.name !== "string" ||
      typeof row.mode !== "string" ||
      !Array.isArray(row.actions)
    ) {
      return null
    }
    return scenario as NonNullable<ReturnType<typeof scenarioById>>
  } catch {
    return null
  }
}
