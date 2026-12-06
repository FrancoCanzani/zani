import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import { site, siteConversion, siteFunnel } from "../../../db/schema"
import { createDb } from "../../../lib/db"
import { requireSession } from "../../../middleware/session"
import { requireWorkspaceMember } from "../../../middleware/workspace"
import type { AppEnv } from "../../../types"
import { workspaceFromContext } from "../workspaces/lib/context"
import { canManageBusiness, parseWorkspaceRole } from "../workspaces/lib/schema"

import { loadSite } from "./lib/load"
import { serializeSite } from "./lib/serialize"

export const remove = new Hono<AppEnv>()
  .delete(
    "/:siteId/server-key",
    requireSession,
    requireWorkspaceMember,
    async (c) => {
      const current = workspaceFromContext(c.var)
      const role = parseWorkspaceRole(current.membership.role)
      if (!role || !canManageBusiness(role)) {
        return c.json({ error: "forbidden" as const }, 403)
      }

      const db = createDb(c.env)
      const existing = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId")
      )
      if (!existing) {
        return c.json({ error: "not_found" as const }, 404)
      }
      if (existing.revokedAt !== null) {
        return c.json({ error: "revoked" as const }, 409)
      }

      await db
        .update(site)
        .set({ serverKeyHash: null })
        .where(eq(site.id, existing.id))

      return c.json(
        {
          site: serializeSite({ ...existing, hasServerKey: false }),
        },
        200
      )
    }
  )
  .delete(
    "/:siteId/conversions/:conversionId",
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
        c.req.param("siteId")
      )
      if (!matched) {
        return c.json({ error: "not_found" as const }, 404)
      }

      const conversionId = c.req.param("conversionId")
      const deleted = await db
        .delete(siteConversion)
        .where(
          and(
            eq(siteConversion.id, conversionId),
            eq(siteConversion.siteId, matched.id)
          )
        )
        .returning({ id: siteConversion.id })

      if (deleted.length === 0) {
        return c.json({ error: "not_found" as const }, 404)
      }

      return c.json({ ok: true as const }, 200)
    }
  )
  .delete(
    "/:siteId/funnels/:funnelId",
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
        c.req.param("siteId")
      )
      if (!matched) {
        return c.json({ error: "not_found" as const }, 404)
      }

      const deleted = await db
        .delete(siteFunnel)
        .where(
          and(
            eq(siteFunnel.id, c.req.param("funnelId")),
            eq(siteFunnel.siteId, matched.id)
          )
        )
        .returning({ id: siteFunnel.id })

      if (deleted.length === 0) {
        return c.json({ error: "not_found" as const }, 404)
      }

      return c.json({ ok: true as const }, 200)
    }
  )
  .delete(
    "/:siteId",
    requireSession,
    requireWorkspaceMember,
    async (c) => {
      const current = workspaceFromContext(c.var)
      const role = parseWorkspaceRole(current.membership.role)
      if (!role || !canManageBusiness(role)) {
        return c.json({ error: "forbidden" as const }, 403)
      }

      const db = createDb(c.env)
      const existing = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId")
      )
      if (!existing) {
        return c.json({ error: "not_found" as const }, 404)
      }

      await db.delete(site).where(eq(site.id, existing.id))
      return c.json({ ok: true as const }, 200)
    }
  )
