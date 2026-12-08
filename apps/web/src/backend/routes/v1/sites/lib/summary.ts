import { and, eq, gte, lt, sql } from "drizzle-orm"

import { event, site } from "../../../../db/schema"
import { humanTrafficCondition, liveEventCondition } from "../../../../lib/actor"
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
  const lastBucket = Math.floor(now / stepMs) * stepMs
  const firstBucket = lastBucket - (buckets - 1) * stepMs
  // D1 binds numbers as floats, so divide-then-multiply needs an explicit floor.
  const bucket = sql<number>`cast((${event.timestamp} / ${stepMs}) as integer) * ${stepMs}`
  const conditions = trafficConditions({
    breakdown: undefined,
    eventFilter: undefined,
  })

  const [sites, traffic, series] = await Promise.all([
    db
      .select({ id: site.id })
      .from(site)
      .where(eq(site.workspaceId, workspaceId)),
    db
      .select({
        siteId: event.siteId,
        visitors: sql<number>`count(distinct case when ${event.timestamp} >= ${windowStart} then ${event.visitorId} end)`,
        previousVisitors: sql<number>`count(distinct case when ${event.timestamp} < ${windowStart} then ${event.visitorId} end)`,
        views: sql<number>`coalesce(sum(case when ${event.timestamp} >= ${windowStart} then 1 else 0 end), 0)`,
        online: sql<number>`count(distinct case when ${event.timestamp} >= ${onlineSince} and ${humanTrafficCondition()} then ${event.visitorId} end)`,
      })
      .from(event)
      .innerJoin(site, eq(site.id, event.siteId))
      .where(
        and(
          eq(site.workspaceId, workspaceId),
          gte(event.timestamp, previousStart),
          lt(event.timestamp, now),
          ...conditions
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
          gte(event.timestamp, firstBucket),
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

  const quietSiteIds = sites
    .map(({ id }) => id)
    .filter((id) => {
      const row = trafficBySite.get(id)
      return (
        asNumber(row?.visitors) === 0 &&
        asNumber(row?.previousVisitors) === 0 &&
        asNumber(row?.views) === 0
      )
    })

  const seenQuietSites = new Set(
    (
      await Promise.all(
        quietSiteIds.map(async (id) => {
          const [row] = await db
            .select({ id: event.id })
            .from(event)
            .where(and(eq(event.siteId, id), liveEventCondition()))
            .limit(1)
          return row ? id : null
        })
      )
    ).filter((id): id is string => id !== null)
  )

  return sites.map(({ id }) => {
    const row = trafficBySite.get(id)
    const perBucket = seriesBySite.get(id)
    const visitors = asNumber(row?.visitors)
    const previousVisitors = asNumber(row?.previousVisitors)
    const views = asNumber(row?.views)
    const points = Array.from(
      { length: buckets },
      (_, index) => perBucket?.get(firstBucket + index * stepMs) ?? 0
    )
    return {
      siteId: id,
      visitors,
      previousVisitors,
      views,
      online: asNumber(row?.online),
      hasEvents:
        visitors > 0 ||
        previousVisitors > 0 ||
        views > 0 ||
        seenQuietSites.has(id),
      points,
    }
  })
}