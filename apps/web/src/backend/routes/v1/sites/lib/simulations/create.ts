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
    preferLocalRunner?: boolean
  }
) {
  const isBrowserMode =
    input.scenario.mode === "human" || input.scenario.mode === "browser_agent"
  const needsRunner = isBrowserMode && input.preferLocalRunner === true
  const runnerToken = needsRunner ? randomToken() : null
  const id = newId()
  const now = Date.now()
  const baseUrl = input.baseUrl.startsWith("http")
    ? input.baseUrl
    : `https://${matched.domain}`

  await db.insert(siteSimulation).values({
    id,
    siteId: matched.id,
    mode: input.scenario.mode,
    scenarioId: input.scenario.id,
    runs: input.runs,
    speedMs: input.speedMs,
    baseUrl,
    status: "queued",
    currentAction: needsRunner
      ? "Waiting for local runner"
      : isBrowserMode
        ? "Starting browser"
        : "Starting",
    pagesVisited: "[]",
    eventsGenerated: 0,
    errorsJson: "[]",
    diagnosticsJson: "[]",
    resultJson: "",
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
    isBrowserMode,
  }
}
