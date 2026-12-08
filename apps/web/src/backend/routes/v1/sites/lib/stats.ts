import type { AnyColumn, SQL } from "drizzle-orm"
import { and, asc, desc, eq, gte, lt, ne, notLike, or, sql } from "drizzle-orm"

import { analyticsSession, event, eventProp } from "../../../../db/schema"
import {
  actorTrafficCondition,
  humanTrafficCondition,
  liveEventCondition,
  liveSessionCondition,
} from "../../../../lib/actor"
import type { ActorType } from "../../../../lib/actor"
import type { Database } from "../../../../lib/db"
import { sourceFor } from "../../../../lib/source"

import {
  hasPropFilters,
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
  allEvents?: boolean
}): SQL[] {
  const conditions: SQL[] = [liveEventCondition()]
  const actorClause = actorCondition(input)
  if (actorClause) conditions.push(actorClause)
  if (input.breakdown === "actor_provider") {
    conditions.push(ne(event.actorProvider, ""))
  }
  if (input.allEvents || input.eventFilter !== undefined) return conditions
  conditions.push(
    isCustomEventBreakdown(input.breakdown)
      ? ne(event.name, pageviewName)
      : eq(event.name, pageviewName)
  )
  return conditions
}

export function bucketSql(
  grain: Grain,
  timeZone?: string,
  column: AnyColumn = event.timestamp
) {
  const size = bucketSize(grain)
  if (!timeZone || timeZone === "UTC") {
    // D1 binds numbers as floats, so divide-then-multiply needs an explicit floor.
    return sql<number>`cast((${column} / ${size}) as integer) * ${size}`
  }
  const offsetMs = timezoneOffsetMs(timeZone, Date.now())
  return sql<number>`cast(((${column} + ${offsetMs}) / ${size}) as integer) * ${size} - ${offsetMs}`
}

export function timezoneOffsetMs(timeZone: string, atMs: number): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
      hour: "2-digit",
    }).formatToParts(new Date(atMs))
    const raw = parts.find((part) => part.type === "timeZoneName")?.value
    if (!raw || raw === "GMT" || raw === "UTC") return 0
    const match = raw.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/)
    if (!match) return 0
    const sign = match[1] === "-" ? -1 : 1
    const hours = Number(match[2] ?? 0)
    const minutes = Number(match[3] ?? 0)
    return sign * (hours * hourMs + minutes * 60_000)
  } catch {
    return 0
  }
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
  extra: SQL[] = [],
  options?: { allEvents?: boolean }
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
      allEvents: options?.allEvents,
    })
  )
}

async function resolveSourceHosts(
  db: Database,
  siteId: string,
  range: StatsRange,
  sources: string[]
) {
  const hosts = await db
    .selectDistinct({ host: event.referrerHost })
    .from(event)
    .where(
      and(
        eq(event.siteId, siteId),
        gte(event.timestamp, range.start),
        lt(event.timestamp, range.end),
        eq(event.utmSource, ""),
        ne(event.referrerHost, ""),
        liveEventCondition()
      )
    )
  const wanted = new Set(sources)
  return hosts
    .map((row) => row.host)
    .filter((host) => wanted.has(sourceFor("", host)))
}

// Channels come from a regex over referrer hosts, so resolve the matching hosts first.
export async function sourceCondition(
  db: Database,
  siteId: string,
  range: StatsRange,
  source: string,
  operator: ReturnType<typeof operatorForKey> = "is"
): Promise<SQL> {
  const values = parseFilterValues(source)
  if (values.length === 0) return sql`1 = 1`

  if (operator === "contains" || operator === "not_contains") {
    const parts = values.flatMap((value) => {
      const needle = value.toLowerCase()
      return [
        sql`lower(${event.utmSource}) like ${`%${needle}%`}`,
        sql`lower(${event.referrerHost}) like ${`%${needle}%`}`,
      ]
    })
    const matched = or(...parts)!
    return operator === "contains" ? matched : sql`not (${matched})`
  }

  const includesDirect = values.includes("direct")
  const named = values.filter((value) => value !== "direct")
  const matching =
    named.length > 0
      ? await resolveSourceHosts(db, siteId, range, named)
      : []
  const clauses: SQL[] = []
  if (includesDirect) {
    clauses.push(and(eq(event.utmSource, ""), eq(event.referrerHost, ""))!)
  }
  for (const value of named) {
    clauses.push(sql`lower(${event.utmSource}) = ${value}`)
  }
  if (matching.length > 0) {
    const hostList = sql`(select value from json_each(${JSON.stringify(matching)}))`
    clauses.push(
      and(eq(event.utmSource, ""), sql`${event.referrerHost} in ${hostList}`)!
    )
  }
  const matched =
    clauses.length === 0
      ? sql`1 = 0`
      : clauses.length === 1
        ? clauses[0]!
        : or(...clauses)!
  return operator === "is_not" ? sql`not (${matched})` : matched
}

export async function averageVisitDurationMs(
  db: Database,
  siteId: string,
  range: StatsRange,
  eventWhere: ReturnType<typeof and>
): Promise<number | null> {
  const sessions = db
    .selectDistinct({ sessionId: event.sessionId })
    .from(event)
    .where(
      and(
        eventWhere,
        ne(event.sessionId, ""),
        sql`${event.sessionKind} in ('browser_human', 'browser_agent')`
      )
    )
    .as("filtered_sessions")

  const [row] = await db
    .select({
      averageDurationMs: sql<
        number | null
      >`avg(case when ${analyticsSession.endedAt} > ${analyticsSession.startedAt} then ${analyticsSession.endedAt} - ${analyticsSession.startedAt} else null end)`,
    })
    .from(analyticsSession)
    .innerJoin(sessions, eq(sessions.sessionId, analyticsSession.id))
    .where(
      and(
        eq(analyticsSession.siteId, siteId),
        liveSessionCondition(),
        gte(analyticsSession.startedAt, range.start),
        lt(analyticsSession.startedAt, range.end)
      )
    )

  if (row?.averageDurationMs == null) return null
  const value = Number(row.averageDurationMs)
  return Number.isFinite(value) ? value : null
}

export function sourceSql() {
  const host = event.referrerHost
  const utm = sql`lower(${event.utmSource})`
  return sql<string>`case
    when ${utm} in ('chatgpt.com', 'openai.com') then 'chatgpt'
    when ${utm} in ('perplexity.ai', 'www.perplexity.ai') then 'perplexity'
    when ${utm} = 'claude.ai' then 'claude'
    when ${utm} in ('gemini.google.com', 'bard.google.com') then 'gemini'
    when ${utm} = 'copilot.microsoft.com' then 'copilot'
    when ${utm} = 'meta.ai' then 'meta ai'
    when ${event.utmSource} != '' then ${utm}
    when ${host} = '' then 'direct'
    when ${host} = 'chatgpt.com' or ${host} like '%.chatgpt.com' or ${host} = 'openai.com' or ${host} like '%.openai.com' then 'chatgpt'
    when ${host} = 'gemini.google.com' or ${host} = 'bard.google.com' then 'gemini'
    when ${host} = 'claude.ai' or ${host} like '%.claude.ai' then 'claude'
    when ${host} = 'perplexity.ai' or ${host} like '%.perplexity.ai' then 'perplexity'
    when ${host} = 'copilot.microsoft.com' or ${host} like '%.copilot.microsoft.com' then 'copilot'
    when ${host} = 'meta.ai' then 'meta ai'
    when ${host} like 'google.%' or ${host} like '%.google.%' then 'google'
    when ${host} = 'bing.com' or ${host} like '%.bing.com' then 'bing'
    when ${host} = 'duckduckgo.com' or ${host} like '%.duckduckgo.com' then 'duckduckgo'
    when ${host} = 't.co' or ${host} like '%.t.co' or ${host} = 'twitter.com' or ${host} like '%.twitter.com' or ${host} = 'x.com' or ${host} like '%.x.com' then 'twitter'
    when ${host} = 'reddit.com' or ${host} like '%.reddit.com' then 'reddit'
    when ${host} = 'news.ycombinator.com' then 'hacker news'
    when ${host} = 'producthunt.com' or ${host} like '%.producthunt.com' then 'product hunt'
    when ${host} = 'linkedin.com' or ${host} like '%.linkedin.com' or ${host} = 'lnkd.in' or ${host} like '%.lnkd.in' then 'linkedin'
    when ${host} = 'facebook.com' or ${host} like '%.facebook.com' or ${host} = 'fb.com' or ${host} like '%.fb.com' then 'facebook'
    when ${host} = 'github.com' or ${host} like '%.github.com' then 'github'
    when ${host} = 'youtube.com' or ${host} like '%.youtube.com' then 'youtube'
    else ${host}
  end`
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
    .limit(pointLimit)
}

function needsPropJoin(
  breakdown: Breakdown | undefined,
  filters: FilterQuery
) {
  return isPropBreakdown(breakdown) || hasPropFilters(filters)
}

export async function loadBreakdownRows(
  db: Database,
  input: {
    breakdown: Breakdown | undefined
    where: ReturnType<typeof and>
    grain: Grain
    timeZone?: string
    filters: FilterQuery
  }
) {
  const { breakdown, where, grain, timeZone, filters } = input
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
      propKey: breakdown === "actor_purpose" ? "$actor_purpose" : "$http_status",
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
  const bucket = bucketSql(grain, timeZone)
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
      .limit(pointLimit)
  }

  if (breakdown) {
    return db
      .select({ series, views, visitors, sessions })
      .from(event)
      .where(scopedWhere)
      .groupBy(series)
      .orderBy(desc(visitors))
      .limit(pointLimit)
  }

  const joinProps = needsPropJoin(breakdown, filters)
  const query = db
    .select({ bucket, series, views, visitors, sessions })
    .from(event)
  const scoped = joinProps
    ? query.where(scopedWhere)
    : query.where(where)
  return scoped.groupBy(bucket, series).orderBy(asc(bucket)).limit(pointLimit)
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
    .limit(pointLimit)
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
  const aiReferrals = sql<number>`count(distinct case when ${event.actorType} = 'human' and ${source} in ('chatgpt', 'claude', 'perplexity', 'gemini', 'copilot', 'meta ai') then ${event.visitorId} end)`
  const humanVisitors = sql<number>`count(distinct case when ${event.actorType} = 'human' then ${event.visitorId} end)`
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
    .limit(pointLimit)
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
    .limit(pointLimit)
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
  const rn =
    input.breakdown === "entry"
      ? sql<number>`row_number() over (partition by ${event.sessionId} order by ${event.timestamp} asc, ${event.id} asc)`.as(
          "rn"
        )
      : sql<number>`row_number() over (partition by ${event.sessionId} order by ${event.timestamp} desc, ${event.id} desc)`.as(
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
    .where(scopedWhere)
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
    .limit(pointLimit)
}

function bucketNumber(value: SQL, grain: Grain, timeZone?: string) {
  const size = bucketSize(grain)
  if (!timeZone || timeZone === "UTC") {
    return sql<number>`cast((${value} / ${size}) as integer) * ${size}`
  }
  const offsetMs = timezoneOffsetMs(timeZone, Date.now())
  return sql<number>`cast(((${value} + ${offsetMs}) / ${size}) as integer) * ${size} - ${offsetMs}`
}

export async function loadChartRates(
  db: Database,
  siteId: string,
  range: StatsRange,
  where: ReturnType<typeof and>,
  timeZone?: string
) {
  const perSession = db
    .select({
      sessionId: event.sessionId,
      events: sql<number>`count(*)`.as("events"),
      started: sql<number>`min(${event.timestamp})`.as("started"),
    })
    .from(event)
    .where(and(where, ne(event.sessionId, "")))
    .groupBy(event.sessionId)
    .as("chart_sessions")

  const bounceBucket = bucketNumber(
    sql`${perSession.started}`,
    range.grain,
    timeZone
  )
  const durationSessions = db
    .selectDistinct({ sessionId: event.sessionId })
    .from(event)
    .where(
      and(
        where,
        ne(event.sessionId, ""),
        sql`${event.sessionKind} in ('browser_human', 'browser_agent')`
      )
    )
    .as("chart_duration_sessions")
  const durationBucket = bucketSql(
    range.grain,
    timeZone,
    analyticsSession.startedAt
  )

  const [bounceRows, durationRows] = await Promise.all([
    db
      .select({
        bucket: bounceBucket,
        sessions: sql<number>`count(*)`,
        bounced: sql<number>`coalesce(sum(case when ${perSession.events} = 1 then 1 else 0 end), 0)`,
      })
      .from(perSession)
      .groupBy(bounceBucket),
    db
      .select({
        bucket: durationBucket,
        averageDurationMs: sql<
          number | null
        >`avg(case when ${analyticsSession.endedAt} > ${analyticsSession.startedAt} then ${analyticsSession.endedAt} - ${analyticsSession.startedAt} else null end)`,
      })
      .from(analyticsSession)
      .innerJoin(
        durationSessions,
        eq(durationSessions.sessionId, analyticsSession.id)
      )
      .where(
        and(
          eq(analyticsSession.siteId, siteId),
          liveSessionCondition(),
          gte(analyticsSession.startedAt, range.start),
          lt(analyticsSession.startedAt, range.end)
        )
      )
      .groupBy(durationBucket),
  ])

  const bounce = new Map<number, number>()
  for (const row of bounceRows) {
    const sessions = asNumber(row.sessions)
    if (sessions === 0) continue
    bounce.set(
      asNumber(row.bucket),
      Math.round((asNumber(row.bounced) / sessions) * 1000) / 10
    )
  }
  const duration = new Map<number, number>()
  for (const row of durationRows) {
    if (row.averageDurationMs == null) continue
    const value = Number(row.averageDurationMs)
    if (!Number.isFinite(value)) continue
    duration.set(asNumber(row.bucket), value)
  }
  return { bounce, duration }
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
  grain: Grain,
  timeZone?: string
): Promise<Map<number, BucketActors>> {
  const bucket = bucketSql(grain, timeZone)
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
