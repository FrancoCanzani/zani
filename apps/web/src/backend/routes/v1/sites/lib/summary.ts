import { and, eq, exists, gte, lt, sql } from "drizzle-orm"

import { event, site } from "../../../../db/schema"
import {
  humanTrafficCondition,
  liveEventCondition,
} from "../../../../lib/actor"
import type { Database } from "../../../../lib/db"

import { asNumber, trafficConditions } from "./stats"

const hourMs = 60 * 60_000
const dayMs = 24 * hourMs
const onlineWindowMs = 5 * 60_000

export type SummaryRange = "24h" | "7d" | "30d"

export type SiteSummary = {
  siteId: string
  visitors: number
  previousVisitors: number
  views: number
  online: number
  hasEvents: boolean
  points: number[]
}

const rangeConfig: Record<
  SummaryRange,
  { windowMs: number; stepMs: number; buckets: number }
> = {
  "24h": { windowMs: dayMs, stepMs: hourMs, buckets: 24 },
  "7d": { windowMs: 7 * dayMs, stepMs: 6 * hourMs, buckets: 28 },
  "30d": { windowMs: 30 * dayMs, stepMs: dayMs, buckets: 30 },
}

export async function loadSiteSummaries(
  db: Database,
  workspaceId: string,
  now: number,
  range: SummaryRange = "7d"
): Promise<SiteSummary[]> {
  const { windowMs, stepMs, buckets } = rangeConfig[range]
  const windowStart = now - windowMs
  const previousStart = windowStart - windowMs
  const onlineSince = now - onlineWindowMs
  const bucket = sql<number>`cast(((${event.timestamp} - ${windowStart}) / ${stepMs}) as integer)`
  const currentPage = sql`${event.timestamp} >= ${windowStart} and ${event.name} = 'pageview'`
  const conditions = trafficConditions({
    breakdown: undefined,
    eventFilter: undefined,
  })

  const [sites, traffic, series] = await Promise.all([
    db
      .select({
        id: site.id,
        hasEvents: exists(
          db
            .select({ id: event.id })
            .from(event)
            .where(and(eq(event.siteId, site.id), liveEventCondition()))
        ),
      })
      .from(site)
      .where(eq(site.workspaceId, workspaceId)),
    db
      .select({
        siteId: event.siteId,
        visitors: sql<number>`count(distinct case when ${currentPage} then ${event.visitorId} end)`,
        previousVisitors: sql<number>`count(distinct case when ${event.timestamp} < ${windowStart} and ${event.name} = 'pageview' then ${event.visitorId} end)`,
        views: sql<number>`coalesce(sum(case when ${currentPage} then 1 else 0 end), 0)`,
        online: sql<number>`count(distinct case when ${event.timestamp} >= ${onlineSince} then ${event.visitorId} end)`,
      })
      .from(event)
      .innerJoin(site, eq(site.id, event.siteId))
      .where(
        and(
          eq(site.workspaceId, workspaceId),
          gte(event.timestamp, previousStart),
          lt(event.timestamp, now),
          humanTrafficCondition(),
          liveEventCondition()
        )
      )
      .groupBy(event.siteId),
    db
      .select({
        siteId: event.siteId,
        bucket,
        visitors: sql<number>`count(distinct ${event.visitorId})`,
      })
      .from(event)
      .innerJoin(site, eq(site.id, event.siteId))
      .where(
        and(
          eq(site.workspaceId, workspaceId),
          gte(event.timestamp, windowStart),
          lt(event.timestamp, now),
          ...conditions
        )
      )
      .groupBy(event.siteId, bucket),
  ])

  const trafficBySite = new Map(traffic.map((row) => [row.siteId, row]))
  const seriesBySite = new Map<string, Map<number, number>>()
  for (const row of series) {
    let perBucket = seriesBySite.get(row.siteId)
    if (!perBucket) {
      perBucket = new Map()
      seriesBySite.set(row.siteId, perBucket)
    }
    perBucket.set(asNumber(row.bucket), asNumber(row.visitors))
  }

  return sites.map(({ id, hasEvents }) => {
    const row = trafficBySite.get(id)
    const perBucket = seriesBySite.get(id)
    const visitors = asNumber(row?.visitors)
    const previousVisitors = asNumber(row?.previousVisitors)
    const views = asNumber(row?.views)
    const points = Array.from(
      { length: buckets },
      (_, index) => perBucket?.get(index) ?? 0
    )
    return {
      siteId: id,
      visitors,
      previousVisitors,
      views,
      online: asNumber(row?.online),
      hasEvents: Boolean(hasEvents),
      points,
    }
  })
}
