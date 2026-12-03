import { zValidator } from "@hono/zod-validator"
import { and, asc, eq, gte, notLike, sql } from "drizzle-orm"
import { Hono } from "hono"

import { event, eventProp, site } from "../../../db/schema"
import {
  humanTrafficCondition,
  liveEventCondition,
} from "../../../lib/actor"
import { createDb } from "../../../lib/db"
import { requireSession } from "../../../middleware/session"
import { requireWorkspaceMember } from "../../../middleware/workspace"
import type { AppEnv } from "../../../types"
import { workspaceFromContext } from "../workspaces/lib/context"

import { loadActorsAnalytics } from "./lib/actors"
import {
  conversionMatchCondition,
  getConversionDefinition,
  goalVisitorCondition,
  listConversionDefinitions,
  loadTrafficGoals,
} from "./lib/conversions"
import { parseFilterValues } from "./lib/filters"
import { loadSite } from "./lib/load"
import { simVisitorPrefix } from "./lib/simulate"
import { actorsQuerySchema, statsQuerySchema } from "./lib/schema"
import { serializeSite } from "./lib/serialize"
import { loadSiteSummaries } from "./lib/summary"
import {
  asNumber,
  averageVisitDurationMs,
  loadBreakdownRows,
  parseRange,
  pointLimit,
  propFilterConditions,
  siteWhere,
  sourceCondition,
} from "./lib/stats"

const onlineWindowMs = 5 * 60_000

export const get = new Hono<AppEnv>()
  .get("/", requireSession, requireWorkspaceMember, async (c) => {
    const current = workspaceFromContext(c.var)
    const db = createDb(c.env)
    const rows = await db
      .select({
        id: site.id,
        name: site.name,
        domain: site.domain,
        createdAt: site.createdAt,
        revokedAt: site.revokedAt,
        serverKeyHash: site.serverKeyHash,
      })
      .from(site)
      .where(eq(site.workspaceId, current.workspace.id))
      .orderBy(asc(site.name))

    return c.json({ sites: rows.map(serializeSite) }, 200)
  })
  .get("/summary", requireSession, requireWorkspaceMember, async (c) => {
    const current = workspaceFromContext(c.var)
    const summaries = await loadSiteSummaries(
      createDb(c.env),
      current.workspace.id,
      Date.now()
    )
    return c.json({ sites: summaries }, 200)
  })
  .get("/:siteId/setup", requireSession, requireWorkspaceMember, async (c) => {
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

    const [[firstView], [lastView], [signups]] = await Promise.all([
      db
        .select({ at: event.timestamp, path: event.path })
        .from(event)
        .where(
          and(
            eq(event.siteId, matched.id),
            liveEventCondition(),
            notLike(event.visitorId, `${simVisitorPrefix}%`)
          )
        )
        .orderBy(asc(event.timestamp))
        .limit(1),
      db
        .select({ at: sql<number | null>`max(${event.timestamp})` })
        .from(event)
        .where(
          and(
            eq(event.siteId, matched.id),
            liveEventCondition(),
            notLike(event.visitorId, `${simVisitorPrefix}%`)
          )
        ),
      db
        .select({
          count: sql<number>`count(*)`,
          first: sql<number | null>`min(${event.timestamp})`,
          last: sql<number | null>`max(${event.timestamp})`,
        })
        .from(event)
        .where(
          and(
            eq(event.siteId, matched.id),
            eq(event.name, "signup"),
            liveEventCondition(),
            notLike(event.visitorId, `${simVisitorPrefix}%`)
          )
        ),
    ])

    return c.json(
      {
        setup: {
          firstPageviewAt: firstView?.at ?? null,
          firstPageviewPath: firstView?.path ?? null,
          lastPageviewAt: lastView?.at ?? null,
          signups: asNumber(signups?.count ?? 0),
          firstSignupAt: signups?.first ?? null,
          lastSignupAt: signups?.last ?? null,
        },
      },
      200
    )
  })
  .get("/:siteId/online", requireSession, requireWorkspaceMember, async (c) => {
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

    const [row] = await db
      .select({ online: sql<number>`count(distinct ${event.visitorId})` })
      .from(event)
      .where(
        and(
          eq(event.siteId, matched.id),
          gte(event.timestamp, Date.now() - onlineWindowMs),
          humanTrafficCondition(),
          liveEventCondition()
        )
      )

    return c.json({ online: asNumber(row?.online ?? 0) }, 200)
  })
  .get(
    "/:siteId/stats",
    requireSession,
    requireWorkspaceMember,
    zValidator("query", statsQuerySchema),
    async (c) => {
      const query = c.req.valid("query")
      const parsed = parseRange(query)
      if (!parsed.ok) {
        return c.json(
          { error: "invalid_range" as const, message: parsed.message },
          400
        )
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

      const range = parsed.range
      const extra = []
      if (query.source) {
        extra.push(
          await sourceCondition(
            db,
            matched.id,
            range,
            query.source,
            query.source_op ?? "is"
          )
        )
      }
      if (query.goal) {
        const definition = await getConversionDefinition(
          db,
          matched.id,
          query.goal
        )
        const match = definition
          ? conversionMatchCondition([definition])
          : undefined
        if (match) {
          extra.push(goalVisitorCondition(matched.id, range, match))
        } else {
          extra.push(sql`1 = 0`)
        }
      }
      const where = siteWhere(matched.id, range, query, extra)
      const propFilters = propFilterConditions(query)
      const joinProps =
        propFilters.length > 0 ||
        query.breakdown === "prop_key" ||
        query.breakdown === "prop_value"
      const views = sql<number>`count(distinct ${event.id})`
      const visitors = sql<number>`count(distinct ${event.visitorId})`
      const sessions = sql<number>`count(distinct ${event.sessionKind} || ':' || ${event.sessionId})`
      const totalsWhere =
        propFilters.length > 0 ? and(where, ...propFilters) : where

      const totalsQuery = db.select({ views, visitors, sessions }).from(event)
      const totalsPromise = joinProps
        ? totalsQuery
            .innerJoin(eventProp, eq(eventProp.eventId, event.id))
            .where(totalsWhere)
        : totalsQuery.where(where)

      const [[totals], [seen], averageDurationMs, rows] = await Promise.all([
        totalsPromise,
        db
          .select({ id: event.id })
          .from(event)
          .where(and(eq(event.siteId, matched.id), liveEventCondition()))
          .limit(1),
        averageVisitDurationMs(db, matched.id, range, where),
        loadBreakdownRows(db, {
          breakdown: query.breakdown,
          where,
          grain: range.grain,
          timeZone: query.tz,
          filters: query,
        }),
      ])

      const totalViews = asNumber(totals?.views)
      const totalVisitors = asNumber(totals?.visitors)
      const totalSessions = asNumber(totals?.sessions)
      const viewsPerVisit =
        totalSessions === 0
          ? 0
          : Math.round((totalViews / totalSessions) * 100) / 100

      let bounceRate = 0
      if (
        parseFilterValues(query.event).length === 0 &&
        !joinProps &&
        totalSessions > 0
      ) {
        const bounced = db
          .select({ sessionId: event.sessionId })
          .from(event)
          .where(where)
          .groupBy(event.sessionId)
          .having(sql`count(*) = 1`)
          .as("bounced")
        const [row] = await db
          .select({ count: sql<number>`count(*)` })
          .from(bounced)
        bounceRate =
          Math.round((asNumber(row?.count) / totalSessions) * 1000) / 10
      }

      const goals =
        query.breakdown === undefined
          ? await loadTrafficGoals(db, matched.id, range, totalVisitors)
          : undefined

      return c.json(
        {
          site: {
            id: matched.id,
            name: matched.name,
            domain: matched.domain,
            revokedAt: matched.revokedAt,
          },
          views: totalViews,
          visitors: totalVisitors,
          sessions: totalSessions,
          bounceRate,
          viewsPerVisit,
          averageDurationMs,
          hasEvents: seen !== undefined,
          truncated: rows.length >= pointLimit,
          points: rows.map((row) => ({
            bucket: "bucket" in row ? asNumber(row.bucket) : null,
            series: typeof row.series === "string" ? row.series : "",
            views: asNumber(row.views),
            visitors: asNumber(row.visitors),
            sessions: asNumber(row.sessions),
          })),
          ...(goals ? { goals } : {}),
        },
        200
      )
    }
  )
  .get(
    "/:siteId/actors",
    requireSession,
    requireWorkspaceMember,
    zValidator("query", actorsQuerySchema),
    async (c) => {
      const query = c.req.valid("query")
      const parsed = parseRange(query)
      if (!parsed.ok) {
        return c.json(
          { error: "invalid_range" as const, message: parsed.message },
          400
        )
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

      const range = parsed.range
      const duration = Math.max(0, range.end - range.start)
      const previous = {
        start: range.start - duration,
        end: range.start,
        grain: range.grain,
      }
      const analytics = await loadActorsAnalytics(
        db,
        matched.id,
        range,
        previous
      )

      return c.json(
        {
          site: {
            id: matched.id,
            name: matched.name,
            domain: matched.domain,
            revokedAt: matched.revokedAt,
          },
          range: {
            start: range.start,
            end: range.end,
            grain: range.grain,
          },
          ...analytics,
        },
        200
      )
    }
  )
  .get(
    "/:siteId/conversions",
    requireSession,
    requireWorkspaceMember,
    async (c) => {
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

      const definitions = await listConversionDefinitions(db, matched.id)
      return c.json(
        {
          site: {
            id: matched.id,
            name: matched.name,
            domain: matched.domain,
            revokedAt: matched.revokedAt,
          },
          definitions,
          suggested: [{ eventName: "signup", label: "Signup" }],
        },
        200
      )
    }
  )
