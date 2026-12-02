import { zValidator } from "@hono/zod-validator"
import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import {
  sessionRecording,
  sessionRecordingChunk,
} from "../../../db/schema"
import { createDb } from "../../../lib/db"
import { newId, nowMs } from "../../../lib/utils"
import type { AppEnv } from "../../../types"
import { resolveAcceptedSimulationId } from "../collect/lib/resolve-simulation"

import {
  enrichFromAnalyticsSession,
  isReplayableSessionKind,
} from "./lib/lifecycle"
import { chunkObjectKey, gzipJson } from "./lib/r2"
import { recordingIngestSchema } from "./lib/schema"
import { serializeRecording } from "./lib/serialize"
import { resolveSiteFromWriteKey } from "./lib/site-auth"

const maxChunkBytes = 900_000

export const post = new Hono<AppEnv>().post(
  "/",
  zValidator("json", recordingIngestSchema),
  async (c) => {
    const writeKey = c.req.header("x-write-key")?.trim()
    if (!writeKey) return c.json({ error: "unauthorized" as const }, 401)

    const body = c.req.valid("json")
    const db = createDb(c.env)
    const resolved = await resolveSiteFromWriteKey(
      db,
      writeKey,
      c.req.header("origin")
    )
    if ("error" in resolved) {
      if (resolved.error === "origin") {
        return c.json(
          { error: "origin" as const, domain: resolved.domain },
          403
        )
      }
      return c.json({ error: "unauthorized" as const }, 401)
    }

    const matched = resolved.site

    if (body.action === "start") {
      const existing = await db
        .select()
        .from(sessionRecording)
        .where(
          and(
            eq(sessionRecording.id, body.recordingId),
            eq(sessionRecording.siteId, matched.id)
          )
        )
        .limit(1)
      if (existing[0]) {
        return c.json({ recording: serializeRecording(existing[0]) }, 200)
      }

      const sessionMeta = await enrichFromAnalyticsSession(
        db,
        matched.id,
        body.sessionId
      )
      if (sessionMeta && !isReplayableSessionKind(sessionMeta.sessionKind)) {
        return c.json({ error: "not_replayable" as const }, 400)
      }

      const simulationId = await resolveAcceptedSimulationId(
        db,
        matched.id,
        body.simulationId
      )

      const actorType =
        sessionMeta?.actorType ||
        (body.actor?.type === "agent" ? "agent" : "human")
      const actorProvider =
        sessionMeta?.actorProvider || body.actor?.provider || ""
      const sessionKind =
        sessionMeta?.sessionKind ||
        (actorType === "agent" ? "browser_agent" : "browser_human")

      if (!isReplayableSessionKind(sessionKind) || actorType === "crawler") {
        return c.json({ error: "not_replayable" as const }, 400)
      }

      const startedAt = nowMs()
      const row = {
        id: body.recordingId,
        siteId: matched.id,
        sessionId: body.sessionId,
        visitorId: sessionMeta?.visitorId || body.anonymousId || "",
        journeyId: sessionMeta?.journeyId || body.sessionId,
        actorType,
        actorProvider,
        sessionKind,
        simulationId: sessionMeta?.simulationId || simulationId || "",
        status: "recording",
        startedAt,
        endedAt: null as number | null,
        durationMs: 0,
        chunkCount: 0,
        byteSize: 0,
        entryPath: sessionMeta?.entryPath || body.path || "",
        retentionDays: 30,
      }
      await db.insert(sessionRecording).values(row)
      return c.json({ recording: serializeRecording(row) }, 201)
    }

    const [recording] = await db
      .select()
      .from(sessionRecording)
      .where(
        and(
          eq(sessionRecording.id, body.recordingId),
          eq(sessionRecording.siteId, matched.id)
        )
      )
      .limit(1)
    if (!recording) return c.json({ error: "not_found" as const }, 404)

    if (body.action === "chunk") {
      if (
        recording.status === "completed" ||
        recording.status === "failed"
      ) {
        return c.json({ error: "closed" as const }, 409)
      }

      const existingChunk = await db
        .select({ id: sessionRecordingChunk.id })
        .from(sessionRecordingChunk)
        .where(
          and(
            eq(sessionRecordingChunk.recordingId, recording.id),
            eq(sessionRecordingChunk.seq, body.seq)
          )
        )
        .limit(1)
      if (existingChunk[0]) {
        return c.json({ ok: true as const, duplicate: true as const }, 200)
      }

      const payload = await gzipJson(body.events)
      if (payload.byteLength > maxChunkBytes) {
        return c.json({ error: "payload_too_large" as const }, 413)
      }

      const key = chunkObjectKey(matched.id, recording.id, body.seq)
      await c.env.RECORDINGS.put(key, payload, {
        httpMetadata: { contentType: "application/gzip" },
        customMetadata: {
          siteId: matched.id,
          recordingId: recording.id,
          seq: String(body.seq),
        },
      })

      await db.insert(sessionRecordingChunk).values({
        id: newId(),
        recordingId: recording.id,
        siteId: matched.id,
        seq: body.seq,
        r2Key: key,
        byteSize: payload.byteLength,
        eventCount: body.events.length,
        startedAt: body.startedAt,
        endedAt: body.endedAt,
      })

      const sessionMeta = await enrichFromAnalyticsSession(
        db,
        matched.id,
        recording.sessionId
      )
      // Late chunks after an unload finalize must not reopen the recording.
      const nextStatus =
        recording.status === "incomplete" ? "incomplete" : "recording"
      await db
        .update(sessionRecording)
        .set({
          chunkCount: recording.chunkCount + 1,
          byteSize: recording.byteSize + payload.byteLength,
          endedAt: Math.max(recording.endedAt ?? 0, body.endedAt),
          durationMs: Math.max(
            0,
            Math.max(recording.endedAt ?? 0, body.endedAt) - recording.startedAt
          ),
          visitorId: sessionMeta?.visitorId || recording.visitorId,
          journeyId: sessionMeta?.journeyId || recording.journeyId,
          actorType: sessionMeta?.actorType || recording.actorType,
          actorProvider: sessionMeta?.actorProvider || recording.actorProvider,
          sessionKind: sessionMeta?.sessionKind || recording.sessionKind,
          simulationId: sessionMeta?.simulationId || recording.simulationId,
          entryPath: sessionMeta?.entryPath || recording.entryPath,
          status: nextStatus,
        })
        .where(eq(sessionRecording.id, recording.id))

      return c.json({ ok: true as const }, 200)
    }

    if (
      recording.status === "completed" ||
      recording.status === "failed"
    ) {
      return c.json({ recording: serializeRecording(recording) }, 200)
    }
    if (
      recording.status === "incomplete" &&
      body.status === "incomplete"
    ) {
      return c.json({ recording: serializeRecording(recording) }, 200)
    }

    const endedAt = body.endedAt ?? recording.endedAt ?? nowMs()
    const sessionMeta = await enrichFromAnalyticsSession(
      db,
      matched.id,
      recording.sessionId
    )
    const next = {
      status: body.status,
      endedAt,
      durationMs: Math.max(0, endedAt - recording.startedAt),
      visitorId: sessionMeta?.visitorId || recording.visitorId,
      journeyId: sessionMeta?.journeyId || recording.journeyId,
      actorType: sessionMeta?.actorType || recording.actorType,
      actorProvider: sessionMeta?.actorProvider || recording.actorProvider,
      sessionKind: sessionMeta?.sessionKind || recording.sessionKind,
      simulationId: sessionMeta?.simulationId || recording.simulationId,
      entryPath: sessionMeta?.entryPath || recording.entryPath,
    }
    await db
      .update(sessionRecording)
      .set(next)
      .where(eq(sessionRecording.id, recording.id))

    return c.json(
      {
        recording: serializeRecording({
          ...recording,
          ...next,
        }),
      },
      200
    )
  }
)
