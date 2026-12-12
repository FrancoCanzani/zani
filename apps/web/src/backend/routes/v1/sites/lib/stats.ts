import type { AnyColumn, SQL } from "drizzle-orm"
import { and, asc, desc, eq, gte, lt, ne, notLike, sql } from "drizzle-orm"

import { analyticsSession, event, eventProp } from "../../../../db/schema"
import {
  actorTrafficCondition,
  humanTrafficCondition,
  liveEventCondition,
  liveSessionCondition,
} from "../../../../lib/actor"
import type { ActorType } from "../../../../lib/actor"
import { bucketStarts } from "../../../../lib/calendar"
import type { Database } from "../../../../lib/db"
import { aiSources, sourceExpression } from "../../../../lib/source"

import {
  columnMatch,
  operatorForKey,
  parseFilterValues,
  propFilterConditions,
  propFilterExistsCondition,
  stringFilterConditions,
  type FilterQuery,
} from "./filters"
import {
  actorFilterValues,
  type ActorFilterValue,
  type Breakdown,
  type FilterKey,
  type Grain,
} from "./schema"

const hourMs = 60 * 60 * 1000
const dayMs = 24 * hourMs
const maxRangeMs = 400 * dayMs
const pageviewName = "pageview"
const pointLimit = 500
const maxBuckets = 1500

export type StatsRange = {
  start: number
  end: number
  grain: Grain
}

const dimensionColumns: Record<
  | Exclude<
      Breakdown,
      | "entry"
      | "exit"
      | "source"
      | "prop_key"
      | "prop_value"
      | "actor_purpose"
      | "http_status"
      | "ai_funnel"
    >
  | Exclude<FilterKey, "source" | "actor" | "actor_purpose" | "http_status">,
  AnyColumn
> = {
  actor_type: event.actorType,
  actor_provider: event.actorProvider,
  path: event.path,
  referrer: event.referrerHost,
  referrer_path: event.referrerPath,
  country: event.country,
  city: event.city,
  browser: event.browser,
  device: event.device,
  os: event.os,
  screen: event.screen,
  event: event.name,
  prop: eventProp.key,
  prop_value: eventProp.value,
  utm_source: event.utmSource,
  utm_medium: event.utmMedium,
  utm_campaign: event.utmCampaign,
  utm_content: event.utmContent,
  utm_term: event.utmTerm,
}

export function parseRange(input: {
  start: string
  end: string
  grain?: Grain
}): { ok: true; range: StatsRange } | { ok: false; message: string } {
  const start = Date.parse(input.start)
  const end = Date.parse(input.end)
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return { ok: false, message: "end must be after start." }
  }
  if (end - start > maxRangeMs) {
    return { ok: false, message: "The range can be at most 400 days." }
  }
  const grain = input.grain ?? "day"
  if ((end - start) / bucketSize(grain) > maxBuckets) {
    return { ok: false, message: "Use a coarser grain for this range." }
  }
  return { ok: true, range: { start, end, grain } }
}

export function bucketSize(grain: Grain): number {
  switch (grain) {
    case "minute":
      return 60_000
    case "hour":
      return hourMs
    case "day":
      return dayMs
    case "week":
      return 7 * dayMs
    default: {
      const exhaustive: never = grain
      return exhaustive
    }
  }
}

function seriesColumn(breakdown: Breakdown | undefined): AnyColumn | null {
  if (
    breakdown === undefined ||
    breakdown === "entry" ||
    breakdown === "exit" ||
    breakdown === "source" ||
    breakdown === "prop_key" ||
    breakdown === "prop_value" ||
    breakdown === "actor_purpose" ||
    breakdown === "http_status" ||
    breakdown === "ai_funnel"
  ) {
    return null
  }
  return dimensionColumns[breakdown]
}

function isPropBreakdown(
  breakdown: Breakdown | undefined
): breakdown is "prop_key" | "prop_value" {
  return breakdown === "prop_key" || breakdown === "prop_value"
}

function isCustomEventBreakdown(breakdown: Breakdown | undefined) {
  return (
    breakdown === "event" ||
    breakdown === "prop_key" ||
    breakdown === "prop_value"
  )
}

export function filterConditions(filters: FilterQuery): SQL[] {
  return stringFilterConditions(filters)
}

function parseActorFilter(
  value: string | undefined
): ActorFilterValue | undefined {
  if (!value) return undefined
  return actorFilterValues.find((item) => item === value)
}

export { propFilterConditions, propFilterExistsCondition } from "./filters"

export function actorCondition(input: {
  actor?: string
  breakdown?: Breakdown
  hasAutomatedFilter?: boolean
}): SQL | undefined {
  const actor = parseActorFilter(input.actor)
  if (input.breakdown === "ai_funnel") {
    return undefined
  }
  if (!actor && !input.hasAutomatedFilter) return humanTrafficCondition()
  if (actor && actor !== "all") {
    return actorTrafficCondition(actor as ActorType)
  }
  return undefined
}

export function hasAutomatedActorFilter(query: FilterQuery): boolean {
  return (
    parseFilterValues(query.actor_provider).length > 0 ||
    parseFilterValues(query.actor_purpose).length > 0 ||
    parseFilterValues(query.http_status).length > 0
  )
}

export function trafficConditions(input: {
  breakdown: Breakdown | undefined
  eventFilter: string | undefined
  actor?: string
  hasAutomatedFilter?: boolean
}): SQL[] {
  const conditions: SQL[] = [liveEventCondition()]
  const actorClause = actorCondition(input)
  if (actorClause) conditions.push(actorClause)
  if (input.breakdown === "actor_provider") {
    conditions.push(ne(event.actorProvider, ""))
  }
  if (input.eventFilter !== undefined) return conditions
  conditions.push(
    isCustomEventBreakdown(input.breakdown)
      ? sql`${event.name} not in ('pageview', 'identify', 'agent_identify')`
      : eq(event.name, pageviewName)
  )
  return conditions
}

export function bucketSql(
  range: StatsRange,
  timeZone?: string,
  column: SQL = sql`${event.timestamp}`
) {
  const size = bucketSize(range.grain)
  const starts = bucketStarts(range.start, range.end, range.grain, timeZone)
  const regular = (start: number) =>
    sql<number>`${start} + cast(((${column} - ${start}) / ${size}) as integer) * ${size}`
  let anchor = starts[0] ?? range.start
  const cases: SQL[] = []
  // Only DST boundaries need explicit branches, keeping long ranges under D1's parameter limit.
  for (let i = 1; i < starts.length; i++) {
    const before = starts[i - 1]!
    const after = starts[i]!
    if (after - before === size) continue
    cases.push(
      sql`when ${column} < ${before} then ${regular(anchor)} when ${column} < ${after} then ${before}`
    )
    anchor = after
  }
  return cases.length
    ? sql<number>`case ${sql.join(cases, sql` `)} else ${regular(anchor)} end`.inlineParams()
    : regular(anchor).inlineParams()
}

export function asNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function siteWhere(
  siteId: string,
  range: StatsRange,
  query: FilterQuery & {
    breakdown?: Breakdown
  },
  extra: SQL[] = []
) {
  const actor = parseActorFilter(query.actor)
  const eventValues = parseFilterValues(query.event)
  return and(
    eq(event.siteId, siteId),
    gte(event.timestamp, range.start),
    lt(event.timestamp, range.end),
    ...filterConditions(query),
    ...extra,
    ...trafficConditions({
      breakdown: query.breakdown,
      eventFilter: eventValues[0],
      actor,
      hasAutomatedFilter: hasAutomatedActorFilter(query),
    })
  )
}

export function sourceCondition(
  source: string,
  operator: ReturnType<typeof operatorForKey> = "is"
): SQL {
  const values = parseFilterValues(source).map((value) => value.toLowerCase())
  return columnMatch(sourceSql(), operator, values) ?? sql`1 = 1`
}

export function sourceSql() {
  return sourceExpression(sql`${event.utmSource}`, sql`${event.referrerHost}`)
}

async function loadSourceBreakdown(
  db: Database,
  where: ReturnType<typeof and>,
  filters: FilterQuery
) {
  const propExists = propFilterExistsCondition(filters)
  const scopedWhere = propExists ? and(where, propExists) : where
  const series = sourceSql()
  const views = sql<number>`count(*)`
  const visitors = sql<number>`count(distinct ${event.visitorId})`
  const sessions = sql<number>`count(distinct ${event.sessionKind} || ':' || ${event.sessionId})`

  return db
    .select({ series, views, visitors, sessions })
    .from(event)
    .where(scopedWhere)
    .groupBy(series)
    .orderBy(desc(visitors))
    .limit(pointLimit + 1)
}

export async function loadBreakdownRows(
  db: Database,
  input: {
    breakdown: Breakdown | undefined
    where: ReturnType<typeof and>
    range: StatsRange
    timeZone?: string
    filters: FilterQuery
  }
) {
  const { breakdown, where, range, timeZone, filters } = input
  const views = sql<number>`count(*)`
  const visitors = sql<number>`count(distinct ${event.visitorId})`
  const sessions = sql<number>`count(distinct ${event.sessionKind} || ':' || ${event.sessionId})`

  if (breakdown === "entry" || breakdown === "exit") {
    return loadEdgeBreakdown(db, { breakdown, where, filters })
  }
  if (breakdown === "source") {
    return loadSourceBreakdown(db, where, filters)
  }
  if (breakdown === "actor_purpose" || breakdown === "http_status") {
    return loadSystemPropBreakdown(db, {
      propKey:
        breakdown === "actor_purpose" ? "$actor_purpose" : "$http_status",
      where,
      filters,
    })
  }
  if (breakdown === "ai_funnel") {
    return loadAiFunnelBreakdown(db, where, filters)
  }

  if (isPropBreakdown(breakdown)) {
    return loadPropBreakdown(db, {
      breakdown,
      where,
      filters,
    })
  }

  const column = seriesColumn(breakdown)
  const series = column ? sql<string>`${column}` : sql<string>`''`
  const propExists = propFilterExistsCondition(filters)
  const scopedWhere = propExists ? and(where, propExists) : where

  if (breakdown === "actor_type" || breakdown === "actor_provider") {
    const verified = sql<number>`count(distinct case when ${event.actorVerified} = 1 then ${event.visitorId} end)`
    return db
      .select({ series, views, visitors, sessions, verified })
      .from(event)
      .where(scopedWhere)
      .groupBy(series)
      .orderBy(desc(visitors))
      .limit(pointLimit + 1)
  }

  if (breakdown) {
    return db
      .select({ series, views, visitors, sessions })
      .from(event)
      .where(scopedWhere)
      .groupBy(series)
      .orderBy(desc(visitors))
      .limit(pointLimit + 1)
  }

  const bucket = bucketSql(range, timeZone)
  return db
    .select({ bucket, series, views, visitors, sessions })
    .from(event)
    .where(scopedWhere)
    .groupBy(bucket, series)
    .orderBy(asc(bucket))
}

async function loadSystemPropBreakdown(
  db: Database,
  input: {
    propKey: "$actor_purpose" | "$http_status"
    where: ReturnType<typeof and>
    filters: FilterQuery
  }
) {
  const series = sql<string>`${eventProp.value}`
  const views = sql<number>`count(*)`
  const visitors = sql<number>`count(distinct ${event.visitorId})`
  const sessions = sql<number>`count(distinct ${event.sessionKind} || ':' || ${event.sessionId})`
  const propExists = propFilterExistsCondition(input.filters)
  const scopedWhere = propExists ? and(input.where, propExists) : input.where

  return db
    .select({ series, views, visitors, sessions })
    .from(event)
    .innerJoin(eventProp, eq(eventProp.eventId, event.id))
    .where(and(scopedWhere, eq(eventProp.key, input.propKey)))
    .groupBy(series)
    .orderBy(desc(views))
    .limit(pointLimit + 1)
}

async function loadAiFunnelBreakdown(
  db: Database,
  where: ReturnType<typeof and>,
  filters: FilterQuery
) {
  const propExists = propFilterExistsCondition(filters)
  const scopedWhere = propExists ? and(where, propExists) : where
  const source = sourceSql()
  const aiFetches = sql<number>`coalesce(sum(case when ${event.actorType} in ('agent', 'crawler') then 1 else 0 end), 0)`
  const aiReferrals = sql<number>`count(distinct case when ${humanTrafficCondition()} and ${source} in ${aiSources} then ${event.visitorId} end)`
  const humanVisitors = sql<number>`count(distinct case when ${humanTrafficCondition()} then ${event.visitorId} end)`
  const totalSessions = sql<number>`count(distinct ${event.sessionKind} || ':' || ${event.sessionId})`

  return db
    .select({
      series: event.path,
      views: aiFetches,
      visitors: aiReferrals,
      sessions: totalSessions,
      aiFetches,
      aiReferrals,
      humanVisitors,
    })
    .from(event)
    .where(scopedWhere)
    .groupBy(event.path)
    .having(sql`${aiFetches} > 0 or ${aiReferrals} > 0`)
    .orderBy(desc(sql`${aiFetches} + (${aiReferrals} * 5)`))
    .limit(pointLimit + 1)
}

async function loadPropBreakdown(
  db: Database,
  input: {
    breakdown: "prop_key" | "prop_value"
    where: ReturnType<typeof and>
    filters: FilterQuery
  }
) {
  const series =
    input.breakdown === "prop_key"
      ? sql<string>`${eventProp.key}`
      : sql<string>`${eventProp.value}`
  const views = sql<number>`count(*)`
  const visitors = sql<number>`count(distinct ${event.visitorId})`
  const sessions = sql<number>`count(distinct ${event.sessionKind} || ':' || ${event.sessionId})`

  return db
    .select({ series, views, visitors, sessions })
    .from(event)
    .innerJoin(eventProp, eq(eventProp.eventId, event.id))
    .where(
      and(
        input.where,
        notLike(eventProp.key, "$%"),
        ...propFilterConditions(input.filters)
      )
    )
    .groupBy(series)
    .orderBy(desc(views))
    .limit(pointLimit + 1)
}

async function loadEdgeBreakdown(
  db: Database,
  input: {
    breakdown: "entry" | "exit"
    where: ReturnType<typeof and>
    filters: FilterQuery
  }
) {
  const propExists = propFilterExistsCondition(input.filters)
  const scopedWhere = propExists ? and(input.where, propExists) : input.where
  const matchingSessions = db
    .select({
      site: event.siteId,
      kind: event.sessionKind,
      session: event.sessionId,
    })
    .from(event)
    .where(and(scopedWhere, ne(event.sessionId, "")))
  const pageviews = and(
    liveEventCondition(),
    eq(event.name, pageviewName),
    sql`(${event.siteId}, ${event.sessionKind}, ${event.sessionId}) in ${matchingSessions}`
  )
  const rn =
    input.breakdown === "entry"
      ? sql<number>`row_number() over (partition by ${event.siteId}, ${event.sessionKind}, ${event.sessionId} order by ${event.timestamp} asc, ${event.id} asc)`.as(
          "rn"
        )
      : sql<number>`row_number() over (partition by ${event.siteId}, ${event.sessionKind}, ${event.sessionId} order by ${event.timestamp} desc, ${event.id} desc)`.as(
          "rn"
        )

  const ranked = db
    .select({
      path: event.path,
      visitorId: event.visitorId,
      sessionId: event.sessionId,
      sessionKind: event.sessionKind,
      rn,
    })
    .from(event)
    .where(pageviews)
    .as("edge_ranked")

  const views = sql<number>`count(*)`
  const visitors = sql<number>`count(distinct ${ranked.visitorId})`
  const sessions = sql<number>`count(distinct ${ranked.sessionKind} || ':' || ${ranked.sessionId})`

  return db
    .select({
      series: ranked.path,
      views,
      visitors,
      sessions,
    })
    .from(ranked)
    .where(eq(ranked.rn, 1))
    .groupBy(ranked.path)
    .orderBy(desc(visitors))
    .limit(pointLimit + 1)
}

export async function loadChartRates(
  db: Database,
  siteId: string,
  range: StatsRange,
  where: ReturnType<typeof and>,
  timeZone?: string
) {
  const selected = db
    .select({
      sessionId: event.sessionId,
      firstMatch: sql<number>`min(${event.timestamp})`.as("first_match"),
    })
    .from(event)
    .where(
      and(
        where,
        ne(event.sessionId, ""),
        sql`${event.sessionKind} in ('browser_human', 'browser_agent')`
      )
    )
    .groupBy(event.sessionId)
    .as("selected_sessions")

  const bucket = bucketSql(range, timeZone, sql`${selected.firstMatch}`)
  const elapsed = sql`${analyticsSession.endedAt} - ${analyticsSession.startedAt}`
  const rows = await db
    .select({
      bucket,
      sessions: sql<number>`count(*)`,
      bounced: sql<number>`sum(case when ${analyticsSession.pageviewCount} = 1 then 1 else 0 end)`,
      measured: sql<number>`sum(case when ${elapsed} > 0 then 1 else 0 end)`,
      totalMs: sql<number>`sum(max(0, ${elapsed}))`,
    })
    .from(analyticsSession)
    .innerJoin(selected, eq(selected.sessionId, analyticsSession.id))
    .where(
      and(
        eq(analyticsSession.siteId, siteId),
        liveSessionCondition(),
        sql`${analyticsSession.pageviewCount} > 0`
      )
    )
    .groupBy(bucket)

  const bounce = new Map<number, number>()
  const duration = new Map<number, number>()
  let bounced = 0
  let sessions = 0
  let measured = 0
  let totalMs = 0
  for (const row of rows) {
    bounce.set(row.bucket, Math.round((row.bounced / row.sessions) * 1000) / 10)
    if (row.measured > 0) duration.set(row.bucket, row.totalMs / row.measured)
    bounced += row.bounced
    sessions += row.sessions
    measured += row.measured
    totalMs += row.totalMs
  }
  return {
    bounce,
    duration,
    bounceRate: sessions ? Math.round((bounced / sessions) * 1000) / 10 : null,
    averageDurationMs: measured ? totalMs / measured : null,
  }
}

export type BucketActors = {
  total: number
  human: number
  agent: number
  crawler: number
  bot: number
}

export async function loadBucketActors(
  db: Database,
  where: ReturnType<typeof and>,
  range: StatsRange,
  timeZone?: string
): Promise<Map<number, BucketActors>> {
  const bucket = bucketSql(range, timeZone)
  const rows = await db
    .select({
      bucket,
      total: sql<number>`count(distinct ${event.visitorId})`,
      human: sql<number>`count(distinct case when ${humanTrafficCondition()} then ${event.visitorId} end)`,
      agent: sql<number>`count(distinct case when ${event.actorType} = 'agent' then ${event.visitorId} end)`,
      crawler: sql<number>`count(distinct case when ${event.actorType} = 'crawler' then ${event.visitorId} end)`,
      bot: sql<number>`count(distinct case when ${event.actorType} = 'bot' then ${event.visitorId} end)`,
    })
    .from(event)
    .where(where)
    .groupBy(bucket)

  const byBucket = new Map<number, BucketActors>()
  for (const row of rows) {
    byBucket.set(asNumber(row.bucket), {
      total: asNumber(row.total),
      human: asNumber(row.human),
      agent: asNumber(row.agent),
      crawler: asNumber(row.crawler),
      bot: asNumber(row.bot),
    })
  }
  return byBucket
}

export { pointLimit }
