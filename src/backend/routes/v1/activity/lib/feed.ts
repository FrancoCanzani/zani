import { and, desc, eq, gte, lt, ne, type SQL } from "drizzle-orm"

import { event, eventProp } from "../../../../db/schema"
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

export type ActivityItem = {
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

async function loadTraffic(
  db: Database,
  siteId: string,
  range: StatsRange,
  query: ActivityQuery,
  names: "pageviews" | "events" | "all"
): Promise<ActivityItem[]> {
  const conditions: SQL[] = [
    eq(event.siteId, siteId),
    gte(event.timestamp, range.start),
    lt(event.timestamp, range.end),
    ...filterConditions(query),
  ]
  if (query.bots !== "1") conditions.push(ne(event.browser, "bot"))
  if (names === "pageviews") conditions.push(eq(event.name, "pageview"))
  if (names === "events") conditions.push(ne(event.name, "pageview"))
  if (query.source) {
    conditions.push(await sourceCondition(db, siteId, range, query.source))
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

  const names =
    query.type === "pageviews"
      ? "pageviews"
      : query.type === "events"
        ? "events"
        : "all"

  const items = await loadTraffic(db, siteId, window, query, names)
  const hasMore = items.length === activityLimit
  return {
    items,
    nextBefore:
      hasMore && items.length > 0 ? items[items.length - 1]!.at : null,
  }
}
