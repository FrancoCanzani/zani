import type { InferSelectModel } from "drizzle-orm"

import type { sessionRecording } from "../../../../db/schema"

type RecordingRow = InferSelectModel<typeof sessionRecording>

export function serializeRecording(row: RecordingRow) {
  return {
    id: row.id,
    sessionId: row.sessionId,
    visitorId: row.visitorId || undefined,
    journeyId: row.journeyId || undefined,
    actorType: row.actorType,
    actorProvider: row.actorProvider || undefined,
    sessionKind: row.sessionKind,
    simulationId: row.simulationId || undefined,
    status: row.status as "recording" | "completed" | "incomplete" | "failed",
    startedAt: row.startedAt,
    endedAt: row.endedAt ?? undefined,
    durationMs: row.durationMs,
    chunkCount: row.chunkCount,
    byteSize: row.byteSize,
    entryPath: row.entryPath || undefined,
    retentionDays: row.retentionDays,
  }
}
