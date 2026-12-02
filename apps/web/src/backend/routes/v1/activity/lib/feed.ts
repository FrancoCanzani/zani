import { and, desc, eq, gte, lt, ne, type SQL } from "drizzle-orm"

import {
  analyticsSession,
  event,
  eventProp,
  visitor,
} from "../../../../db/schema"
import {
  humanTrafficCondition,
  liveEventCondition,
} from "../../../../lib/actor"
import type { Database } from "../../../../lib/db"
import { sourceFor } from "../../../../lib/source"
import {
  filterConditions,
  propFilterConditions,
  sourceCondition,
  type StatsRange,
} from "../../sites/lib/stats"

import type { ActivityQuery } from "./schema"

const activityLimit = 50

export type ActivityItem =
  | {
      kind: "pageview" | "event"
      id: string
      at: number
      name: string
      path: string
      source: string
      referrer: string
      country: string
      city: string
      browser: string
      device: string
    }
  | {
      kind: "signup"
      id: string
      at: number
      firstSource: string
      lastSource: string
      landing: string
      country: string
      firstSeenAt: number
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
  if (query.bots !== "1") conditions.push(humanTrafficCondition())
  if (query.simulated !== "1" && !query.simulation_id) {
    conditions.push(liveEventCondition())
  }
  if (query.event === undefined) conditions.push(ne(event.name, "identify"))
  if (query.source) {
    conditions.push(
      await sourceCondition(db, siteId, range, query.source, {
        includeSimulated:
          query.simulated === "1" || Boolean(query.simulation_id),
      })
    )
  }
  const propFilters = propFilterConditions(query)
  const select = db
    .selectDistinct({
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
    })
    .from(event)
  const scoped =
    propFilters.length > 0
      ? select
          .innerJoin(eventProp, eq(eventProp.eventId, event.id))
          .where(and(...conditions, ...propFilters))
      : select.where(and(...conditions))
  const rows = await scoped.orderBy(desc(event.timestamp)).limit(activityLimit)

  return rows.map((row) => ({
    kind: row.name === "pageview" ? ("pageview" as const) : ("event" as const),
    id: row.id,
    at: row.at,
    name: row.name,
    path: row.path,
    source: sourceFor(row.utmSource, row.referrerHost),
    referrer: row.referrerHost,
    country: row.country,
    city: row.city,
    browser: row.browser,
    device: row.device,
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
  if (query.bots !== "1") conditions.push(humanTrafficCondition())
  if (query.simulated !== "1" && !query.simulation_id) {
    conditions.push(liveEventCondition())
  }
  if (query.source) {
    conditions.push(
      await sourceCondition(db, siteId, range, query.source, {
        includeSimulated:
          query.simulated === "1" || Boolean(query.simulation_id),
      })
    )
  }
  const propFilters = propFilterConditions(query)
  const select = db
    .select({
      id: event.id,
      at: event.timestamp,
      utmSource: event.utmSource,
      referrerHost: event.referrerHost,
      country: event.country,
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
  const scoped =
    propFilters.length > 0
      ? select
          .innerJoin(eventProp, eq(eventProp.eventId, event.id))
          .where(and(...conditions, ...propFilters))
      : select.where(and(...conditions))
  const rows = await scoped.orderBy(desc(event.timestamp)).limit(activityLimit)

  return rows.map((row) => ({
    kind: "signup" as const,
    id: row.id,
    at: row.at,
    firstSource: sourceFor(
      row.firstUtmSource || row.utmSource,
      row.firstReferrerHost || row.referrerHost
    ),
    lastSource: sourceFor(row.utmSource, row.referrerHost),
    landing: row.landingPath || "/",
    country: row.country,
    firstSeenAt: row.firstSeenAt ?? row.sessionStartedAt ?? row.at,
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
  const hasMore = groups.some((group) => group.length === activityLimit)
  return {
    items,
    nextBefore:
      hasMore && items.length > 0 ? items[items.length - 1]!.at : null,
  }
}