import { and, eq, inArray } from "drizzle-orm"

import { siteSimulation } from "../../../../db/schema"
import type { createDb } from "../../../../lib/db"

type Db = ReturnType<typeof createDb>

const activeStatuses = ["queued", "running"] as const

export async function resolveAcceptedSimulationId(
  db: Db,
  siteId: string,
  candidate: string | undefined
): Promise<string> {
  const simulationId = candidate?.trim() || ""
  if (!simulationId) return ""

  const [row] = await db
    .select({
      id: siteSimulation.id,
      status: siteSimulation.status,
      runnerExpiresAt: siteSimulation.runnerExpiresAt,
    })
    .from(siteSimulation)
    .where(
      and(
        eq(siteSimulation.id, simulationId),
        eq(siteSimulation.siteId, siteId),
        inArray(siteSimulation.status, [...activeStatuses])
      )
    )
    .limit(1)

  if (!row) return ""
  if (row.runnerExpiresAt !== null && row.runnerExpiresAt < Date.now()) {
    return ""
  }
  return row.id
}
