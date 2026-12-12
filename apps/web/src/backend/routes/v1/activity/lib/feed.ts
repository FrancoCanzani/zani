import { and, desc, eq, gte, lt, ne, type SQL } from "drizzle-orm"

import {
  analyticsSession,
  event,
  visitor,
} from "../../../../db/schema"
import { liveEventCondition } from "../../../../lib/actor"
import type { Database } from "../../../../lib/db"
import { sourceFor } from "../../../../lib/source"
import {
  actorCondition,
  filterConditions,
  hasAutomatedActorFilter,
  propFilterExistsCondition,
  sourceCondition,
  type StatsRange,
} from "../../sites/lib/stats"

import type { ActivityQuery } from "./schema"

const activityLimit = 50

export type ActivityItem =
  | {
      kind: "pageview" | "event"
      id: string
      sessionId: string
      at: number
      name: string
      path: string
      source: string
      referrer: string
      country: string
      city: string
      browser: string
      device: string
      actorType: string
      actorProvider: string
      actorVerified: boolean
    }
  | {
      kind: "signup"
      id: string
      sessionId: string
      at: number
      firstSource: string
      lastSource: string
      landing: string
      country: string
      firstSeenAt: number
      actorType: string
      actorProvider: string
      actorVerified: boolean
    }

async function loadTraffic(
  db: Database,
  siteId: string,
  range: StatsRange,
  query: ActivityQuery
): Promise<ActivityItem[]> {
  const conditions: SQL[] = [
    eq(event.siteId, siteId),
    gte(event.timestamp, range.start),
    lt(event.timestamp, range.end),
    ...filterConditions(query),
  ]
  const actorClause = actorCondition({
    actor: query.actor,
    hasAutomatedFilter: hasAutomatedActorFilter(query),
  })
  if (actorClause) conditions.push(actorClause)
  conditions.push(liveEventCondition())
  if (query.type === "pageviews") {
    conditions.push(eq(event.name, "pageview"))
  } else {
    conditions.push(ne(event.name, "signup"))
    if (query.event === undefined) {
      conditions.push(ne(event.name, "identify"), ne(event.name, "agent_identify"))
    }
  }
  if (query.source) {
    conditions.push(sourceCondition(query.source, query.source_op))
  }
  const propExists = propFilterExistsCondition(query)
  if (propExists) conditions.push(propExists)

  const rows = await db
    .select({
      id: event.id,
      sessionId: event.sessionId,
      at: event.timestamp,
      name: event.name,
      path: event.path,
      referrerHost: event.referrerHost,
      utmSource: event.utmSource,
      country: event.country,
      city: event.city,
      browser: event.browser,
      device: event.device,
      actorType: event.actorType,
      actorProvider: event.actorProvider,
      actorVerified: event.actorVerified,
    })
    .from(event)
    .where(and(...conditions))
    .orderBy(desc(event.timestamp))
    .limit(activityLimit)

  return rows.map((row) => ({
    kind: row.name === "pageview" ? ("pageview" as const) : ("event" as const),
    id: row.id,
    sessionId: row.sessionId,
    at: row.at,
    name: row.name,
    path: row.path,
    source: sourceFor(row.utmSource, row.referrerHost),
    referrer: row.referrerHost,
    country: row.country,
    city: row.city,
    browser: row.browser,
    device: row.device,
    actorType: row.actorType,
    actorProvider: row.actorProvider,
    actorVerified: row.actorVerified === 1,
  }))
}

async function loadSignups(
  db: Database,
  siteId: string,
  range: StatsRange,
  query: ActivityQuery
): Promise<ActivityItem[]> {
  const conditions: SQL[] = [
    eq(event.siteId, siteId),
    eq(event.name, "signup"),
    gte(event.timestamp, range.start),
    lt(event.timestamp, range.end),
    ...filterConditions(query),
  ]
  const actorClause = actorCondition({
    actor: query.actor,
    hasAutomatedFilter: hasAutomatedActorFilter(query),
  })
  if (actorClause) conditions.push(actorClause)
  conditions.push(liveEventCondition())
  if (query.source) {
    conditions.push(sourceCondition(query.source, query.source_op))
  }
  const propExists = propFilterExistsCondition(query)
  if (propExists) conditions.push(propExists)

  const rows = await db
    .select({
      id: event.id,
      sessionId: event.sessionId,
      at: event.timestamp,
      utmSource: event.utmSource,
      referrerHost: event.referrerHost,
      country: event.country,
      actorType: event.actorType,
      actorProvider: event.actorProvider,
      actorVerified: event.actorVerified,
      landingPath: analyticsSession.landingPath,
      sessionStartedAt: analyticsSession.startedAt,
      firstUtmSource: visitor.firstUtmSource,
      firstReferrerHost: visitor.firstReferrerHost,
      firstSeenAt: visitor.firstSeenAt,
    })
    .from(event)
    .leftJoin(
      analyticsSession,
      and(
        eq(analyticsSession.siteId, event.siteId),
        eq(analyticsSession.id, event.sessionId)
      )
    )
    .leftJoin(
      visitor,
      and(eq(visitor.siteId, event.siteId), eq(visitor.anonymousId, event.visitorId))
    )
    .where(and(...conditions))
    .orderBy(desc(event.timestamp))
    .limit(activityLimit)

  return rows.map((row) => ({
    kind: "signup" as const,
    id: row.id,
    sessionId: row.sessionId,
    at: row.at,
    firstSource: sourceFor(
      row.firstUtmSource ?? row.utmSource,
      row.firstReferrerHost ?? row.referrerHost
    ),
    lastSource: sourceFor(row.utmSource, row.referrerHost),
    landing: row.landingPath || "/",
    country: row.country,
    firstSeenAt: row.firstSeenAt ?? row.sessionStartedAt ?? row.at,
    actorType: row.actorType,
    actorProvider: row.actorProvider,
    actorVerified: row.actorVerified === 1,
  }))
}

export async function loadActivity(
  db: Database,
  siteId: string,
  range: StatsRange,
  query: ActivityQuery
) {
  const window: StatsRange = {
    ...range,
    end:
      query.before === undefined
        ? range.end
        : Math.min(range.end, query.before),
  }
  const wants = (type: Exclude<ActivityQuery["type"], "all">) =>
    query.type === "all" || query.type === type

  const groups = await Promise.all([
    wants("pageviews") ? loadTraffic(db, siteId, window, query) : [],
    wants("signups") ? loadSignups(db, siteId, window, query) : [],
  ])

  const items = groups
    .flat()
    .sort((a, b) => b.at - a.at)
    .slice(0, activityLimit)

  const hasMore = items.length === activityLimit
  return {
    items,
    nextBefore:
      hasMore && items.length > 0 ? items[items.length - 1]!.at : null,
  }
}
