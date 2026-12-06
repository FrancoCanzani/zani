import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import {
  sessionRecording,
  sessionRecordingChunk,
} from "../../../../db/schema"
import { createDb } from "../../../../lib/db"
import { requireSession } from "../../../../middleware/session"
import { requireWorkspaceMember } from "../../../../middleware/workspace"
import type { AppEnv } from "../../../../types"
import { workspaceFromContext } from "../../workspaces/lib/context"
import { canManageBusiness, parseWorkspaceRole } from "../../workspaces/lib/schema"
import { loadSite } from "../lib/load"

export const remove = new Hono<AppEnv>().delete(
  "/:recordingId",
  requireSession,
  requireWorkspaceMember,
  async (c) => {
    const current = workspaceFromContext(c.var)
    const role = parseWorkspaceRole(current.membership.role)
    if (!role || !canManageBusiness(role)) {
      return c.json({ error: "forbidden" as const }, 403)
    }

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

    const chunks = await db
      .select({ r2Key: sessionRecordingChunk.r2Key })
      .from(sessionRecordingChunk)
      .where(eq(sessionRecordingChunk.recordingId, row.id))

    for (const chunk of chunks) {
      await c.env.RECORDINGS.delete(chunk.r2Key)
    }

    await db
      .delete(sessionRecording)
      .where(eq(sessionRecording.id, row.id))

    return c.json({ ok: true as const }, 200)
  }
)
