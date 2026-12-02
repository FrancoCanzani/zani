import { and, eq } from "drizzle-orm"

import {
  analyticsSession,
  sessionRecording,
} from "../../../../db/schema"
import type { Database } from "../../../../lib/db"
import { nowMs } from "../../../../lib/utils"

// Abandoned "recording" rows become incomplete so partial R2 chunks stay playable.
const staleRecordingMs = 30 * 60 * 1000

export async function enrichFromAnalyticsSession(
  db: Database,
  siteId: string,
  sessionId: string
) {
  const [row] = await db
    .select()
    .from(analyticsSession)
    .where(
      and(eq(analyticsSession.id, sessionId), eq(analyticsSession.siteId, siteId))
    )
    .limit(1)
  if (!row) return null
  return {
    visitorId: row.visitorId,
    journeyId: row.journeyId || row.id,
    actorType: row.actorType,
    actorProvider: row.actorProvider,
    sessionKind: row.sessionKind,
    simulationId: row.simulationId,
    entryPath: row.entryPath || row.landingPath || "",
  }
}

export async function markStaleRecordings(db: Database, siteId: string) {
  const cutoff = nowMs() - staleRecordingMs
  const rows = await db
    .select({
      id: sessionRecording.id,
      startedAt: sessionRecording.startedAt,
      endedAt: sessionRecording.endedAt,
    })
    .from(sessionRecording)
    .where(
      and(
        eq(sessionRecording.siteId, siteId),
        eq(sessionRecording.status, "recording")
      )
    )
  for (const row of rows) {
    if (row.startedAt > cutoff) continue
    await db
      .update(sessionRecording)
      .set({
        status: "incomplete",
        endedAt: row.endedAt ?? row.startedAt,
        durationMs: Math.max(0, (row.endedAt ?? row.startedAt) - row.startedAt),
      })
      .where(eq(sessionRecording.id, row.id))
  }
}

export function isReplayableSessionKind(kind: string) {
  return kind === "browser_human" || kind === "browser_agent"
}
