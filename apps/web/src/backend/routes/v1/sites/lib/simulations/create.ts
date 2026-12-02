import { eq } from "drizzle-orm"
import type { ScenarioDefinition } from "@zani-analytics/playground"

import { site, siteSimulation } from "../../../../../db/schema"
import type { createDb } from "../../../../../lib/db"
import { newId, randomToken, sha256Hex } from "../../../../../lib/utils"

import { runnerTokenTtlMs } from "./schema"

type Db = ReturnType<typeof createDb>
type SiteRow = typeof site.$inferSelect

export async function createSimulationRecord(
  db: Db,
  matched: SiteRow,
  input: {
    scenario: ScenarioDefinition
    runs: number
    speedMs: number
    baseUrl: string
    persistScenario?: boolean
  }
) {
  const needsRunner =
    input.scenario.mode === "human" || input.scenario.mode === "browser_agent"
  const runnerToken = needsRunner ? randomToken() : null
  const id = newId()
  const now = Date.now()
  const baseUrl = input.baseUrl.startsWith("http")
    ? input.baseUrl
    : `https://${matched.domain}`
  const scenarioId =
    input.persistScenario && input.scenario.id === "custom-directions"
      ? `custom-${id}`
      : input.scenario.id

  await db.insert(siteSimulation).values({
    id,
    siteId: matched.id,
    mode: input.scenario.mode,
    scenarioId,
    runs: input.runs,
    speedMs: input.speedMs,
    baseUrl,
    status: "queued",
    currentAction: needsRunner ? "waiting_for_runner" : "queued",
    pagesVisited: "[]",
    eventsGenerated: 0,
    errorsJson: "[]",
    diagnosticsJson: "[]",
    resultJson: input.persistScenario
      ? JSON.stringify({ scenario: { ...input.scenario, id: scenarioId } })
      : "",
    runnerTokenHash: runnerToken ? await sha256Hex(runnerToken) : null,
    runnerClaimedAt: null,
    runnerExpiresAt: needsRunner ? now + runnerTokenTtlMs : null,
    startedAt: null,
    completedAt: null,
    createdAt: now,
  })

  const [row] = await db
    .select()
    .from(siteSimulation)
    .where(eq(siteSimulation.id, id))
    .limit(1)

  return {
    row: row!,
    runnerToken,
    baseUrl,
    needsRunner,
  }
}
