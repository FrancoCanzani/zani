import { zValidator } from "@hono/zod-validator"
import { and, asc, desc, eq, gte, notLike, sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import {
  analyticsSession,
  event,
  eventProp,
  sessionRecording,
  site,
  visitor,
} from "../../../db/schema"
import {
  humanTrafficCondition,
  liveEventCondition,
} from "../../../lib/actor"
import { createDb } from "../../../lib/db"
import { sourceFor } from "../../../lib/source"
import { requireSession } from "../../../middleware/session"
import { requireWorkspaceMember } from "../../../middleware/workspace"
import type { AppEnv } from "../../../types"
import { workspaceFromContext } from "../workspaces/lib/context"

import { auditSiteAiReadiness, loadAiReport } from "./lib/ai"
import {
  conversionMatchCondition,
  getConversionDefinition,
  goalVisitorCondition,
  goalVisitorExcludedCondition,
  listConversionDefinitions,
  loadGoalSeries,
  loadTrafficGoals,
} from "./lib/conversions"
import { parseFilterValues } from "./lib/filters"
import { listFunnels, loadFunnelReport } from "./lib/funnels"
import { loadSite } from "./lib/load"
import { eventRangeWhere } from "./lib/range"
import { simVisitorPrefix } from "./lib/simulate"
import { statsQuerySchema } from "./lib/schema"
import { serializeSite } from "./lib/serialize"
import { loadSiteSummaries } from "./lib/summary"
import {
  actorCondition,
  asNumber,
  averageVisitDurationMs,
  filterConditions,
  hasAutomatedActorFilter,
  loadBreakdownRows,
  loadBucketActors,
  loadChartRates,
  parseRange,
  pointLimit,
  propFilterConditions,
  propFilterExistsCondition,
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
  .get(
    "/summary",
    requireSession,
    requireWorkspaceMember,
    zValidator(
      "query",
      z.object({
        range: z.enum(["24h", "7d", "30d"]).optional(),
      })
    ),
    async (c) => {
      const current = workspaceFromContext(c.var)
      const { range } = c.req.valid("query")
      const summaries = await loadSiteSummaries(
        createDb(c.env),
        current.workspace.id,
        Date.now(),
        range ?? "7d"
      )
      return c.json({ sites: summaries }, 200)
    }
  )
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
      let goalMatch: ReturnType<typeof conversionMatchCondition> = undefined
      if (query.goal) {
        const definition = await getConversionDefinition(
          db,
          matched.id,
          query.goal
        )
        goalMatch = definition
          ? conversionMatchCondition([definition])
          : undefined
      }
      const where = siteWhere(matched.id, range, query, extra)
      const propExists = propFilterExistsCondition(query)
      const openWhere = propExists ? and(where, propExists) : where
      const actorClause = actorCondition({
        actor: query.actor,
        hasAutomatedFilter: hasAutomatedActorFilter(query),
      })
      const baseGoalScope = and(eventRangeWhere(matched.id, range), actorClause)
      const hasAudienceFilters =
        extra.length > 0 ||
        filterConditions(query).length > 0 ||
        propExists !== undefined
      const goalScope = hasAudienceFilters
        ? and(
            baseGoalScope,
            sql`${event.visitorId} in (select distinct ${event.visitorId} from ${event} where ${openWhere})`
          )
        : baseGoalScope
      const goalExcludes = query.goal_op === "is_not"
      const scopedWhere = query.goal
        ? and(
            where,
            goalMatch
              ? goalExcludes
                ? goalVisitorExcludedCondition(baseGoalScope, goalMatch)
                : goalVisitorCondition(baseGoalScope, goalMatch)
              : sql`1 = 0`
          )
        : where
      const propFilters = propFilterConditions(query)
      const joinProps =
        propFilters.length > 0 ||
        query.breakdown === "prop_key" ||
        query.breakdown === "prop_value"
      const views = sql<number>`count(distinct ${event.id})`
      const visitors = sql<number>`count(distinct ${event.visitorId})`
      const sessions = sql<number>`count(distinct ${event.sessionKind} || ':' || ${event.sessionId})`
      const totalsWhere = propExists ? and(scopedWhere, propExists) : scopedWhere

      const totalsPromise = db
        .select({ views, visitors, sessions })
        .from(event)
        .where(totalsWhere)

      const allActorsBaseWhere = siteWhere(
        matched.id,
        range,
        {
          ...query,
          actor: "all",
          actor_provider: undefined,
          actor_purpose: undefined,
          http_status: undefined,
        },
        extra
      )
      const allActorsWhere = propExists
        ? and(allActorsBaseWhere, propExists)
        : allActorsBaseWhere

      const [
        [totals],
        [seen],
        averageDurationMs,
        rows,
        chartRates,
        bucketActors,
        conversionPoints,
        openVisitors,
      ] = await Promise.all([
        totalsPromise,
        db
          .select({ id: event.id })
          .from(event)
          .where(and(eq(event.siteId, matched.id), liveEventCondition()))
          .limit(1),
        averageVisitDurationMs(db, matched.id, range, totalsWhere),
        loadBreakdownRows(db, {
          breakdown: query.breakdown,
          where:
            goalMatch &&
            !goalExcludes &&
            (query.breakdown === "prop_key" ||
              query.breakdown === "prop_value")
              ? and(where, goalMatch)
              : scopedWhere,
          grain: range.grain,
          timeZone: query.tz,
          filters: query,
        }),
        query.breakdown === undefined && (!query.goal || goalExcludes)
          ? loadChartRates(db, matched.id, range, totalsWhere, query.tz)
          : Promise.resolve(null),
        query.breakdown === undefined &&
        (query.actor === undefined || query.actor === "all") &&
        (!query.goal || goalExcludes)
          ? loadBucketActors(db, allActorsWhere, range.grain, query.tz)
          : Promise.resolve(null),
        query.breakdown === undefined && goalMatch && !goalExcludes
          ? loadGoalSeries(db, goalScope, range, goalMatch, query.tz)
          : Promise.resolve(undefined),
        query.goal && !goalExcludes
          ? db
              .select({ visitors })
              .from(event)
              .where(openWhere)
              .then((result) => asNumber(result[0]?.visitors))
          : Promise.resolve(undefined),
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
          .where(totalsWhere)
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
          ? await loadTrafficGoals(
              db,
              matched.id,
              goalScope,
              openVisitors ?? totalVisitors
            )
          : undefined

      const mappedPoints = rows.map((row) => {
        const bucket = "bucket" in row ? asNumber(row.bucket) : null
        const actors =
          bucketActors && bucket !== null ? bucketActors.get(bucket) : undefined
        return {
          bucket,
          series: typeof row.series === "string" ? row.series : "",
          views: asNumber(row.views),
          visitors: asNumber(row.visitors),
          sessions: asNumber(row.sessions),
          ...("verified" in row ? { verified: asNumber(row.verified) } : {}),
          ...("aiFetches" in row &&
          "aiReferrals" in row &&
          "humanVisitors" in row
            ? {
                aiFetches: asNumber(row.aiFetches),
                aiReferrals: asNumber(row.aiReferrals),
                humanVisitors: asNumber(row.humanVisitors),
              }
            : {}),
          ...(chartRates && bucket !== null
            ? {
                bounceRate: chartRates.bounce.get(bucket) ?? 0,
                durationMs: chartRates.duration.get(bucket) ?? 0,
              }
            : {}),
          ...(actors
            ? {
                actorTotal: actors.total,
                actorHuman: actors.human,
                actorAgent: actors.agent,
                actorCrawler: actors.crawler,
                actorBot: actors.bot,
              }
            : {}),
        }
      })

      if (bucketActors && query.breakdown === undefined) {
        const seenBuckets = new Set(
          mappedPoints
            .map((point) => point.bucket)
            .filter((bucket): bucket is number => bucket !== null)
        )
        for (const [bucket, actors] of bucketActors) {
          if (seenBuckets.has(bucket)) continue
          mappedPoints.push({
            bucket,
            series: "",
            views: 0,
            visitors: 0,
            sessions: 0,
            ...(chartRates
              ? {
                  bounceRate: chartRates.bounce.get(bucket) ?? 0,
                  durationMs: chartRates.duration.get(bucket) ?? 0,
                }
              : {}),
            actorTotal: actors.total,
            actorHuman: actors.human,
            actorAgent: actors.agent,
            actorCrawler: actors.crawler,
            actorBot: actors.bot,
          })
        }
        mappedPoints.sort((a, b) => (a.bucket ?? 0) - (b.bucket ?? 0))
      }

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
          points: mappedPoints,
          ...(conversionPoints ? { conversionPoints } : {}),
          ...(goals ? { goals } : {}),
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
  .get(
    "/:siteId/properties",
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

      const visitors = sql<number>`count(distinct ${event.visitorId})`
      const keys = await db
        .select({
          key: eventProp.key,
          visitors,
        })
        .from(eventProp)
        .innerJoin(event, eq(eventProp.eventId, event.id))
        .where(
          and(eq(eventProp.siteId, matched.id), notLike(eventProp.key, "$%"))
        )
        .groupBy(eventProp.key)
        .orderBy(desc(visitors))
        .limit(100)

      return c.json(
        {
          keys: keys.map((row) => ({
            key: row.key,
            visitors: asNumber(row.visitors),
          })),
        },
        200
      )
    }
  )
  .get("/:siteId/funnels", requireSession, requireWorkspaceMember, async (c) => {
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

    const funnels = await listFunnels(db, matched.id)
    return c.json(
      {
        funnels: funnels.map((funnel) => ({
          id: funnel.id,
          name: funnel.name,
          createdAt: funnel.createdAt,
          steps: funnel.steps.map((step) => ({
            position: step.position,
            conversionId: step.conversionId,
            label: step.label,
            kind: step.kind,
          })),
        })),
      },
      200
    )
  })
  .get(
    "/:siteId/funnels/:funnelId/stats",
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

      const funnels = await listFunnels(db, matched.id)
      const funnel = funnels.find((row) => row.id === c.req.param("funnelId"))
      if (!funnel) {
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
      let goalMatch: ReturnType<typeof conversionMatchCondition> = undefined
      if (query.goal) {
        const definition = await getConversionDefinition(
          db,
          matched.id,
          query.goal
        )
        goalMatch = definition
          ? conversionMatchCondition([definition])
          : undefined
      }
      const where = siteWhere(matched.id, range, query, extra, {
        allEvents: true,
      })
      const actorClause = actorCondition({
        actor: query.actor,
        hasAutomatedFilter: hasAutomatedActorFilter(query),
      })
      const baseGoalScope = and(eventRangeWhere(matched.id, range), actorClause)
      const goalExcludes = query.goal_op === "is_not"
      const scopedWhere = query.goal
        ? and(
            where,
            goalMatch
              ? goalExcludes
                ? goalVisitorExcludedCondition(baseGoalScope, goalMatch)
                : goalVisitorCondition(baseGoalScope, goalMatch)
              : sql`1 = 0`
          )
        : where

      const report = await loadFunnelReport(db, scopedWhere, funnel.steps)
      return c.json(
        {
          funnel: {
            id: funnel.id,
            name: funnel.name,
          },
          ...report,
        },
        200
      )
    }
  )
  .get(
    "/:siteId/sessions/:sessionId",
    requireSession,
    requireWorkspaceMember,
    zValidator(
      "param",
      z.object({
        siteId: z.string().trim().min(1).max(128),
        sessionId: z.string().trim().min(1).max(128),
      })
    ),
    async (c) => {
      const current = workspaceFromContext(c.var)
      const { siteId, sessionId } = c.req.valid("param")
      const db = createDb(c.env)
      const matched = await loadSite(db, current.workspace.id, siteId)
      if (!matched) {
        return c.json({ error: "not_found" as const }, 404)
      }

      const [sessionRow] = await db
        .select()
        .from(analyticsSession)
        .where(
          and(
            eq(analyticsSession.siteId, matched.id),
            eq(analyticsSession.id, sessionId)
          )
        )
        .limit(1)

      const eventRows = await db
        .select({
          id: event.id,
          at: event.timestamp,
          name: event.name,
          path: event.path,
          referrerHost: event.referrerHost,
          utmSource: event.utmSource,
          country: event.country,
          city: event.city,
          browser: event.browser,
          device: event.device,
          os: event.os,
          visitorId: event.visitorId,
          actorType: event.actorType,
          actorProvider: event.actorProvider,
          actorVerified: event.actorVerified,
        })
        .from(event)
        .where(
          and(
            eq(event.siteId, matched.id),
            eq(event.sessionId, sessionId),
            liveEventCondition()
          )
        )
        .orderBy(asc(event.timestamp))
        .limit(200)

      if (!sessionRow && eventRows.length === 0) {
        return c.json({ error: "not_found" as const }, 404)
      }

      const first = eventRows[0]
      const last = eventRows[eventRows.length - 1]
      const visitorId = sessionRow?.visitorId || first?.visitorId || ""

      const [[visitorRow], [recordingRow]] = await Promise.all([
        visitorId
          ? db
              .select({
                userId: visitor.userId,
                email: visitor.email,
                firstPath: visitor.firstPath,
                firstReferrerHost: visitor.firstReferrerHost,
                firstUtmSource: visitor.firstUtmSource,
                firstSeenAt: visitor.firstSeenAt,
              })
              .from(visitor)
              .where(
                and(
                  eq(visitor.siteId, matched.id),
                  eq(visitor.anonymousId, visitorId)
                )
              )
              .limit(1)
          : Promise.resolve([undefined]),
        db
          .select({
            id: sessionRecording.id,
            status: sessionRecording.status,
            durationMs: sessionRecording.durationMs,
          })
          .from(sessionRecording)
          .where(
            and(
              eq(sessionRecording.siteId, matched.id),
              eq(sessionRecording.sessionId, sessionId)
            )
          )
          .orderBy(desc(sessionRecording.startedAt))
          .limit(1),
      ])

      const startedAt = sessionRow?.startedAt ?? first?.at ?? 0
      const endedAt = sessionRow?.endedAt ?? last?.at ?? startedAt

      return c.json(
        {
          session: {
            id: sessionId,
            visitorId,
            startedAt,
            endedAt,
            durationMs: Math.max(0, endedAt - startedAt),
            entryPath: sessionRow?.entryPath || first?.path || "/",
            exitPath: sessionRow?.exitPath || last?.path || "/",
            actorType: sessionRow?.actorType || first?.actorType || "human",
            actorProvider:
              sessionRow?.actorProvider || first?.actorProvider || "",
            actorVerified:
              (sessionRow?.actorVerified ?? first?.actorVerified ?? 0) === 1,
            country: first?.country || "",
            city: first?.city || "",
            browser: first?.browser || "",
            device: first?.device || "",
            os: first?.os || "",
            source: first
              ? sourceFor(first.utmSource, first.referrerHost)
              : "direct",
            recordingId: recordingRow?.id ?? null,
          },
          visitor: visitorRow
            ? {
                userId: visitorRow.userId || null,
                email: visitorRow.email || null,
                firstPath: visitorRow.firstPath || null,
                firstSource: sourceFor(
                  visitorRow.firstUtmSource,
                  visitorRow.firstReferrerHost
                ),
                firstSeenAt: visitorRow.firstSeenAt,
              }
            : null,
          events: eventRows.map((row) => ({
            id: row.id,
            at: row.at,
            name: row.name,
            path: row.path,
            source: sourceFor(row.utmSource, row.referrerHost),
          })),
        },
        200
      )
    }
  )
  .get(
    "/:siteId/ai",
    requireSession,
    requireWorkspaceMember,
    zValidator(
      "query",
      z.object({
        start: z.string().trim().min(1),
        end: z.string().trim().min(1),
        grain: statsQuerySchema.shape.grain,
        tz: statsQuerySchema.shape.tz,
        goal: statsQuerySchema.shape.goal,
      })
    ),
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

      const report = await loadAiReport(db, {
        siteId: matched.id,
        range: parsed.range,
        goalId: query.goal,
      })

      return c.json(report, 200)
    }
  )
  .get(
    "/:siteId/ai/audit",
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

      const audit = await auditSiteAiReadiness(matched.domain)
      return c.json(audit, 200)
    }
  )
