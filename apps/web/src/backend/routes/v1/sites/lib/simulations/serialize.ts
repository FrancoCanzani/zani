import { scenarioById } from "@zani-analytics/playground"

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

export function serializeSimulation(row: Row, options?: { runnerToken?: string }) {
  const scenario = scenarioById(row.scenarioId)
  return {
    id: row.id,
    siteId: row.siteId,
    mode: row.mode,
    scenarioId: row.scenarioId,
    scenarioName: scenario?.name ?? row.scenarioId,
    scenarioDescription: scenario?.description ?? "",
    runs: row.runs,
    speedMs: row.speedMs,
    status: row.status,
    currentAction: row.currentAction,
    pagesVisited: parseJsonArray(row.pagesVisited),
    eventsGenerated: row.eventsGenerated,
    errors: parseJsonArray(row.errorsJson),
    result: parseJsonObject(row.resultJson),
    expected: scenario?.expected ?? null,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    needsRunner: row.mode === "human" || row.mode === "browser_agent",
    runnerToken: options?.runnerToken,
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
    expected: scenario.expected,
  }
}
