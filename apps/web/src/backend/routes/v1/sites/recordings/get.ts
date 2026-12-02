import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, lt } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import {
  sessionRecording,
  sessionRecordingChunk,
} from "../../../../db/schema"
import { createDb } from "../../../../lib/db"
import { requireSession } from "../../../../middleware/session"
import { requireWorkspaceMember } from "../../../../middleware/workspace"
import type { AppEnv } from "../../../../types"
import {
  markStaleRecordings,
} from "../../recordings/lib/lifecycle"
import { gunzipJson } from "../../recordings/lib/r2"
import { recordingsListQuerySchema } from "../../recordings/lib/schema"
import { serializeRecording } from "../../recordings/lib/serialize"
import { workspaceFromContext } from "../../workspaces/lib/context"
import { loadSite } from "../lib/load"

export const get = new Hono<AppEnv>()
  .get(
    "/",
    requireSession,
    requireWorkspaceMember,
    zValidator("query", recordingsListQuerySchema),
    async (c) => {
      const query = c.req.valid("query")
      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId") ?? ""
      )
      if (!matched) return c.json({ error: "not_found" as const }, 404)

      await markStaleRecordings(db, matched.id)

      const limit = query.limit ?? 20
      const filters = [eq(sessionRecording.siteId, matched.id)]
      if (query.sessionId) {
        filters.push(eq(sessionRecording.sessionId, query.sessionId))
      }
      if (query.journeyId) {
        filters.push(eq(sessionRecording.journeyId, query.journeyId))
      }
      if (query.simulationId) {
        filters.push(eq(sessionRecording.simulationId, query.simulationId))
      }
      if (query.actorType) {
        filters.push(eq(sessionRecording.actorType, query.actorType))
      }
      if (query.cursor) {
        const cursor = Number(query.cursor)
        if (Number.isFinite(cursor)) {
          filters.push(lt(sessionRecording.startedAt, cursor))
        }
      }

      const rows = await db
        .select()
        .from(sessionRecording)
        .where(and(...filters))
        .orderBy(desc(sessionRecording.startedAt))
        .limit(limit + 1)

      const hasMore = rows.length > limit
      const page = hasMore ? rows.slice(0, limit) : rows
      const nextCursor = hasMore
        ? String(page[page.length - 1]?.startedAt ?? "")
        : undefined

      return c.json(
        {
          recordings: page.map(serializeRecording),
          nextCursor: nextCursor || undefined,
        },
        200
      )
    }
  )
  .get(
    "/:recordingId",
    requireSession,
    requireWorkspaceMember,
    async (c) => {
      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId") ?? ""
      )
      if (!matched) return c.json({ error: "not_found" as const }, 404)

      const [row] = await db
        .select()
        .from(sessionRecording)
        .where(
          and(
            eq(sessionRecording.id, c.req.param("recordingId") ?? ""),
            eq(sessionRecording.siteId, matched.id)
          )
        )
        .limit(1)
      if (!row) return c.json({ error: "not_found" as const }, 404)

      const chunks = await db
        .select({
          seq: sessionRecordingChunk.seq,
          byteSize: sessionRecordingChunk.byteSize,
          eventCount: sessionRecordingChunk.eventCount,
          startedAt: sessionRecordingChunk.startedAt,
          endedAt: sessionRecordingChunk.endedAt,
        })
        .from(sessionRecordingChunk)
        .where(eq(sessionRecordingChunk.recordingId, row.id))
        .orderBy(sessionRecordingChunk.seq)

      return c.json(
        {
          recording: serializeRecording(row),
          chunks,
        },
        200
      )
    }
  )
  .get(
    "/:recordingId/events",
    requireSession,
    requireWorkspaceMember,
    zValidator(
      "query",
      z.object({
        fromSeq: z.coerce.number().int().min(0).optional(),
        limit: z.coerce.number().int().min(1).max(50).optional(),
      })
    ),
    async (c) => {
      const query = c.req.valid("query")
      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId") ?? ""
      )
      if (!matched) return c.json({ error: "not_found" as const }, 404)

      const recordingId = c.req.param("recordingId") ?? ""
      const [row] = await db
        .select()
        .from(sessionRecording)
        .where(
          and(
            eq(sessionRecording.id, recordingId),
            eq(sessionRecording.siteId, matched.id)
          )
        )
        .limit(1)
      if (!row) return c.json({ error: "not_found" as const }, 404)

      const fromSeq = query.fromSeq ?? 0
      const limit = query.limit ?? 20
      const chunks = await db
        .select()
        .from(sessionRecordingChunk)
        .where(
          and(
            eq(sessionRecordingChunk.recordingId, row.id),
            eq(sessionRecordingChunk.siteId, matched.id)
          )
        )
        .orderBy(sessionRecordingChunk.seq)

      const selected = chunks
        .filter((chunk) => chunk.seq >= fromSeq)
        .slice(0, limit)

      const events: unknown[] = []
      for (const chunk of selected) {
        const object = await c.env.RECORDINGS.get(chunk.r2Key)
        if (!object) continue
        const payload = await gunzipJson(await object.arrayBuffer())
        if (Array.isArray(payload)) events.push(...payload)
      }

      const last = selected[selected.length - 1]
      const nextSeq =
        last && chunks.some((chunk) => chunk.seq > last.seq)
          ? last.seq + 1
          : undefined

      return c.json(
        {
          recordingId: row.id,
          events,
          nextSeq,
          complete: nextSeq === undefined,
        },
        200
      )
    }
  )
