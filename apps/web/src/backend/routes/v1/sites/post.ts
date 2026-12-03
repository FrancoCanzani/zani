import { zValidator } from "@hono/zod-validator"
import { and, eq, inArray, like } from "drizzle-orm"
import { Hono } from "hono"

import {
  analyticsSession,
  event,
  eventProp,
  site,
  siteConversion,
} from "../../../db/schema"
import {
  chunk,
  columnCount,
  createDb,
  rowsPerInsert,
  runBatch,
} from "../../../lib/db"
import type { Database } from "../../../lib/db"
import { newId, nowMs, randomToken, sha256Hex } from "../../../lib/utils"
import { requireSession } from "../../../middleware/session"
import { requireWorkspaceMember } from "../../../middleware/workspace"
import type { AppEnv } from "../../../types"
import { workspaceFromContext } from "../workspaces/lib/context"
import { canManageBusiness, parseWorkspaceRole } from "../workspaces/lib/schema"

import { isReservedConversionName } from "./lib/conversions"
import { loadSite } from "./lib/load"
import {
  createConversionBodySchema,
  createSiteBodySchema,
} from "./lib/schema"
import { serializeSite } from "./lib/serialize"
import { buildSimulation, simVisitorPrefix } from "./lib/simulate"

function clearSimulated(db: Database, siteId: string) {
  const simulatedEvents = and(
    eq(event.siteId, siteId),
    like(event.visitorId, `${simVisitorPrefix}%`)
  )
  return [
    db.delete(eventProp).where(
      and(
        eq(eventProp.siteId, siteId),
        inArray(
          eventProp.eventId,
          db.select({ id: event.id }).from(event).where(simulatedEvents)
        )
      )
    ),
    db.delete(event).where(simulatedEvents),
    db
      .delete(analyticsSession)
      .where(
        and(
          eq(analyticsSession.siteId, siteId),
          like(analyticsSession.visitorId, `${simVisitorPrefix}%`)
        )
      ),
  ]
}

export const post = new Hono<AppEnv>()
  .post(
    "/",
    requireSession,
    requireWorkspaceMember,
    zValidator("json", createSiteBodySchema),
    async (c) => {
      const current = workspaceFromContext(c.var)
      const role = parseWorkspaceRole(current.membership.role)
      if (!role || !canManageBusiness(role)) {
        return c.json({ error: "forbidden" as const }, 403)
      }

      const body = c.req.valid("json")
      const db = createDb(c.env)
      const writeKey = randomToken()
      const serverKey = randomToken()
      const created = {
        id: newId(),
        workspaceId: current.workspace.id,
        name: body.name,
        domain: body.domain,
        writeKeyHash: await sha256Hex(writeKey),
        serverKeyHash: await sha256Hex(serverKey),
        createdAt: nowMs(),
        revokedAt: null,
      }

      await db.insert(site).values(created)

      return c.json(
        {
          site: serializeSite({
            ...created,
            hasServerKey: true,
          }),
          writeKey,
          serverKey,
        },
        201
      )
    }
  )
  .post(
    "/:siteId/revoke",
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

      const revokedAt = existing.revokedAt ?? nowMs()
      if (existing.revokedAt === null) {
        await db.update(site).set({ revokedAt }).where(eq(site.id, existing.id))
      }

      return c.json(
        {
          site: serializeSite({ ...existing, revokedAt }),
        },
        200
      )
    }
  )
  .post(
    "/:siteId/write-key",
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

      const writeKey = randomToken()
      const writeKeyHash = await sha256Hex(writeKey)
      await db
        .update(site)
        .set({ writeKeyHash })
        .where(eq(site.id, existing.id))

      return c.json(
        {
          site: serializeSite(existing),
          writeKey,
        },
        200
      )
    }
  )
  .post(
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

      const serverKey = randomToken()
      const serverKeyHash = await sha256Hex(serverKey)
      await db
        .update(site)
        .set({ serverKeyHash })
        .where(eq(site.id, existing.id))

      return c.json(
        {
          site: serializeSite({ ...existing, hasServerKey: true }),
          serverKey,
        },
        200
      )
    }
  )
  .post(
    "/:siteId/simulate",
    requireSession,
    requireWorkspaceMember,
    async (c) => {
      if (c.env.ENVIRONMENT !== "development") {
        return c.json({ error: "not_found" as const }, 404)
      }

      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId")
      )
      if (!matched) {
        return c.json({ error: "not_found" as const }, 404)
      }
      if (matched.revokedAt !== null) {
        return c.json({ error: "revoked" as const }, 409)
      }

      const simulation = buildSimulation(matched.id)
      const statements = [
        ...clearSimulated(db, matched.id),
        ...chunk(
          simulation.events,
          rowsPerInsert(columnCount(simulation.events[0]))
        ).map((part) => db.insert(event).values(part)),
        ...chunk(
          simulation.sessions,
          rowsPerInsert(columnCount(simulation.sessions[0]))
        ).map((part) => db.insert(analyticsSession).values(part)),
        ...chunk(
          simulation.props,
          rowsPerInsert(columnCount(simulation.props[0]))
        ).map((part) => db.insert(eventProp).values(part)),
      ]
      for (const part of chunk(statements, 50)) {
        await runBatch(db, part)
      }

      return c.json(
        {
          inserted: simulation.events.length,
          signups: simulation.signups,
        },
        200
      )
    }
  )
  .post(
    "/:siteId/purge",
    requireSession,
    requireWorkspaceMember,
    async (c) => {
      if (c.env.ENVIRONMENT !== "development") {
        return c.json({ error: "not_found" as const }, 404)
      }

      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId")
      )
      if (!matched) {
        return c.json({ error: "not_found" as const }, 404)
      }
      if (matched.revokedAt !== null) {
        return c.json({ error: "revoked" as const }, 409)
      }

      await runBatch(db, clearSimulated(db, matched.id))
      return c.json({ removed: true }, 200)
    }
  )
  .post(
    "/:siteId/conversions",
    requireSession,
    requireWorkspaceMember,
    zValidator("json", createConversionBodySchema),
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
      if (matched.revokedAt !== null) {
        return c.json({ error: "revoked" as const }, 409)
      }

      const body = c.req.valid("json")
      const kind = body.kind ?? "event"
      if (kind === "event") {
        const eventName = body.eventName
        if (!eventName) {
          return c.json(
            {
              error: "invalid_event" as const,
              message: "Event name is required.",
            },
            400
          )
        }
        if (isReservedConversionName(eventName)) {
          return c.json(
            {
              error: "invalid_event" as const,
              message: "System event names cannot be conversions.",
            },
            400
          )
        }
      } else if (!body.pathPattern) {
        return c.json(
          {
            error: "invalid_event" as const,
            message: "Page path is required.",
          },
          400
        )
      }

      const created = {
        id: newId(),
        siteId: matched.id,
        kind,
        eventName: kind === "event" ? body.eventName! : "",
        pathPattern: kind === "page" ? body.pathPattern! : "",
        label: body.label,
        createdAt: nowMs(),
      }

      try {
        await db.insert(siteConversion).values(created)
      } catch {
        return c.json({ error: "conflict" as const }, 409)
      }

      return c.json(
        {
          definition: {
            id: created.id,
            kind: created.kind,
            eventName: created.eventName,
            pathPattern: created.pathPattern,
            label: created.label,
            createdAt: created.createdAt,
          },
        },
        201
      )
    }
  )
