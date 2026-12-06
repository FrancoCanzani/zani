import type { SQL } from "drizzle-orm"
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm"

import {
  analyticsSession,
  event,
  siteConversion,
} from "../../../../db/schema"
import type { Database } from "../../../../lib/db"

import { pathPatternToLike } from "./filters"
import {
  eventRangeWhere,
  sessionRangeWhere,
  systemEventNames,
} from "./range"
import type { ConversionKind } from "./schema"
import { asNumber, bucketSql, type StatsRange } from "./stats"

const eligibleSessionKinds = [
  "browser_human",
  "browser_agent",
  "server_task",
] as const

export type AssociationConfidence =
  | "explicit_journey"
  | "explicit_task"
  | "explicit_session"
  | "unassociated"

export type ConversionDefinition = {
  id: string
  kind: ConversionKind
  eventName: string
  pathPattern: string
  label: string
  createdAt: number
}

export type ConversionOverview = {
  conversions: number
  previousConversions: number
  eligibleJourneys: number
  previousEligibleJourneys: number
  conversionRate: number | null
  previousConversionRate: number | null
}

export type ConversionActorRow = {
  actorType: string
  conversions: number
  eligibleJourneys: number | null
  conversionRate: number | null
}

export type ConversionProviderRow = {
  provider: string
  conversions: number
  share: number
}

export type ConversionLandingRow = {
  path: string
  conversions: number
  actorType: string
}

export type ConversionJourneyRow = {
  journeyId: string
  sessionKind: string
  actorType: string
  actorProvider: string
  landingPath: string
  eventName: string
  confidence: AssociationConfidence
  conversions: number
}

export type ConversionTrendPoint = {
  bucket: number
  conversions: number
}

export type ConversionsAnalytics = {
  configured: boolean
  definitions: ConversionDefinition[]
  overview: ConversionOverview | null
  byActor: ConversionActorRow[]
  byProvider: ConversionProviderRow[]
  byLanding: ConversionLandingRow[]
  journeys: ConversionJourneyRow[]
  trends: ConversionTrendPoint[]
}

export function isReservedConversionName(name: string) {
  return (systemEventNames as readonly string[]).includes(name)
}

export function parseConversionKind(value: string | null | undefined): ConversionKind {
  return value === "page" ? "page" : "event"
}

export function conversionMatchCondition(
  definitions: Array<Pick<ConversionDefinition, "kind" | "eventName" | "pathPattern">>
): SQL | undefined {
  const parts: SQL[] = []
  const eventNames = definitions
    .filter((row) => row.kind === "event" && row.eventName)
    .map((row) => row.eventName)
  if (eventNames.length > 0) {
    parts.push(inArray(event.name, eventNames))
  }
  for (const row of definitions) {
    if (row.kind !== "page" || !row.pathPattern) continue
    parts.push(
      and(
        eq(event.name, "pageview"),
        sql`${event.path} like ${pathPatternToLike(row.pathPattern)} escape '\\'`
      )!
    )
  }
  if (parts.length === 0) return undefined
  if (parts.length === 1) return parts[0]
  return or(...parts)
}

export function eventConversionNames(
  definitions: Array<Pick<ConversionDefinition, "kind" | "eventName">>
) {
  return definitions
    .filter((row) => row.kind === "event" && row.eventName)
    .map((row) => row.eventName)
}

export function associationConfidence(input: {
  journeyId: string
  sessionId: string
  taskId: string
  sessionKind: string
}): AssociationConfidence {
  if (
    input.taskId !== "" &&
    (input.sessionKind === "server_task" ||
      input.sessionKind === "browser_agent")
  ) {
    return "explicit_task"
  }
  if (input.journeyId !== "") return "explicit_journey"
  if (input.sessionId !== "") return "explicit_session"
  return "unassociated"
}

function rate(conversions: number, eligible: number): number | null {
  if (eligible <= 0) return null
  return conversions / eligible
}

function isEligibleConversionKind() {
  return sql`${event.sessionKind} in ('browser_human', 'browser_agent', 'server_task')`
}

export async function listConversionDefinitions(
  db: Database,
  siteId: string
): Promise<ConversionDefinition[]> {
  const rows = await db
    .select({
      id: siteConversion.id,
      kind: siteConversion.kind,
      eventName: siteConversion.eventName,
      pathPattern: siteConversion.pathPattern,
      label: siteConversion.label,
      createdAt: siteConversion.createdAt,
    })
    .from(siteConversion)
    .where(eq(siteConversion.siteId, siteId))
    .orderBy(asc(siteConversion.createdAt))

  return rows.map((row) => ({
    id: row.id,
    kind: parseConversionKind(row.kind),
    eventName: row.eventName,
    pathPattern: row.pathPattern,
    label: row.label,
    createdAt: row.createdAt,
  }))
}

export async function getConversionDefinition(
  db: Database,
  siteId: string,
  conversionId: string
) {
  const definitions = await listConversionDefinitions(db, siteId)
  return definitions.find((row) => row.id === conversionId) ?? null
}

async function loadEligibleJourneyCounts(
  db: Database,
  siteId: string,
  range: StatsRange
) {
  return db
    .select({
      actorType: analyticsSession.actorType,
      journeys: sql<number>`count(*)`,
    })
    .from(analyticsSession)
    .where(
      and(
        sessionRangeWhere(siteId, range),
        inArray(analyticsSession.sessionKind, [...eligibleSessionKinds])
      )
    )
    .groupBy(analyticsSession.actorType)
}

export async function loadConversionsAnalytics(
  db: Database,
  siteId: string,
  range: StatsRange,
  previous: StatsRange
): Promise<ConversionsAnalytics> {
  const definitions = await listConversionDefinitions(db, siteId)

  if (definitions.length === 0) {
    return {
      configured: false,
      definitions: [],
      overview: null,
      byActor: [],
      byProvider: [],
      byLanding: [],
      journeys: [],
      trends: [],
    }
  }

  const match = conversionMatchCondition(definitions)
  if (!match) {
    return {
      configured: false,
      definitions,
      overview: null,
      byActor: [],
      byProvider: [],
      byLanding: [],
      journeys: [],
      trends: [],
    }
  }
  const conversionWhere = (rangeValue: StatsRange) =>
    and(eventRangeWhere(siteId, rangeValue), match)
  const rateWhere = (rangeValue: StatsRange) =>
    and(conversionWhere(rangeValue), isEligibleConversionKind())

  const [
    currentTotals,
    previousTotals,
    currentRateTotals,
    previousRateTotals,
    currentEligible,
    previousEligible,
    actorRows,
    providerRows,
    landingRows,
    journeyRows,
    trendRows,
  ] = await Promise.all([
    db
      .select({
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .where(conversionWhere(range)),
    db
      .select({
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .where(conversionWhere(previous)),
    db
      .select({
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .where(rateWhere(range)),
    db
      .select({
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .where(rateWhere(previous)),
    loadEligibleJourneyCounts(db, siteId, range),
    loadEligibleJourneyCounts(db, siteId, previous),
    db
      .select({
        actorType: event.actorType,
        conversions: sql<number>`count(*)`,
        rateConversions: sql<number>`sum(case when ${isEligibleConversionKind()} then 1 else 0 end)`,
      })
      .from(event)
      .where(conversionWhere(range))
      .groupBy(event.actorType),
    db
      .select({
        provider: event.actorProvider,
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .where(conversionWhere(range))
      .groupBy(event.actorProvider)
      .orderBy(desc(sql`count(*)`))
      .limit(50),
    db
      .select({
        path: sql<string>`coalesce(nullif(${analyticsSession.landingPath}, ''), ${event.path})`,
        actorType: event.actorType,
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .leftJoin(
        analyticsSession,
        and(
          eq(analyticsSession.siteId, event.siteId),
          eq(analyticsSession.id, event.sessionId)
        )
      )
      .where(
        and(
          conversionWhere(range),
          sql`(
            (${event.taskId} != '' and ${event.sessionKind} in ('server_task', 'browser_agent'))
            or ${event.journeyId} != ''
            or ${event.sessionId} != ''
          )`
        )
      )
      .groupBy(
        sql`coalesce(nullif(${analyticsSession.landingPath}, ''), ${event.path})`,
        event.actorType
      )
      .orderBy(desc(sql`count(*)`))
      .limit(25),
    db
      .select({
        journeyId: sql<string>`case
          when ${event.journeyId} != '' then ${event.journeyId}
          else ${event.sessionId}
        end`,
        sessionKind: event.sessionKind,
        actorType: event.actorType,
        actorProvider: event.actorProvider,
        landingPath: sql<string>`coalesce(nullif(${analyticsSession.landingPath}, ''), ${event.path})`,
        eventName: event.name,
        taskId: event.taskId,
        sessionId: event.sessionId,
        rawJourneyId: event.journeyId,
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .leftJoin(
        analyticsSession,
        and(
          eq(analyticsSession.siteId, event.siteId),
          eq(analyticsSession.id, event.sessionId)
        )
      )
      .where(conversionWhere(range))
      .groupBy(
        sql`case when ${event.journeyId} != '' then ${event.journeyId} else ${event.sessionId} end`,
        event.sessionKind,
        event.actorType,
        event.actorProvider,
        sql`coalesce(nullif(${analyticsSession.landingPath}, ''), ${event.path})`,
        event.name,
        event.taskId,
        event.sessionId,
        event.journeyId
      )
      .orderBy(desc(sql`count(*)`))
      .limit(50),
    db
      .select({
        bucket: sql<number>`(${event.timestamp} / ${86_400_000}) * ${86_400_000}`,
        conversions: sql<number>`count(*)`,
      })
      .from(event)
      .where(conversionWhere(range))
      .groupBy(sql`(${event.timestamp} / ${86_400_000}) * ${86_400_000}`)
      .orderBy(asc(sql`(${event.timestamp} / ${86_400_000}) * ${86_400_000}`)),
  ])

  const conversions = asNumber(currentTotals[0]?.conversions)
  const previousConversions = asNumber(previousTotals[0]?.conversions)
  const rateConversions = asNumber(currentRateTotals[0]?.conversions)
  const previousRateConversions = asNumber(previousRateTotals[0]?.conversions)
  const eligibleJourneys = currentEligible.reduce(
    (sum, row) => sum + asNumber(row.journeys),
    0
  )
  const previousEligibleJourneys = previousEligible.reduce(
    (sum, row) => sum + asNumber(row.journeys),
    0
  )
  const eligibleByActor = new Map(
    currentEligible.map((row) => [row.actorType, asNumber(row.journeys)])
  )

  const byActor: ConversionActorRow[] = actorRows.map((row) => {
    const actorType = row.actorType || "unknown"
    const actorConversions = asNumber(row.conversions)
    const actorRateConversions = asNumber(row.rateConversions)
    const eligible =
      actorType === "crawler" || actorType === "bot"
        ? null
        : (eligibleByActor.get(actorType) ?? 0)
    return {
      actorType,
      conversions: actorConversions,
      eligibleJourneys: eligible,
      conversionRate:
        eligible == null ? null : rate(actorRateConversions, eligible),
    }
  })

  for (const [actorType, journeys] of eligibleByActor) {
    if (byActor.some((row) => row.actorType === actorType)) continue
    byActor.push({
      actorType,
      conversions: 0,
      eligibleJourneys: journeys,
      conversionRate: rate(0, journeys),
    })
  }

  byActor.sort((a, b) => b.conversions - a.conversions)

  const providerTotal = providerRows.reduce(
    (sum, row) => sum + asNumber(row.conversions),
    0
  )

  return {
    configured: true,
    definitions,
    overview: {
      conversions,
      previousConversions,
      eligibleJourneys,
      previousEligibleJourneys,
      conversionRate: rate(rateConversions, eligibleJourneys),
      previousConversionRate: rate(
        previousRateConversions,
        previousEligibleJourneys
      ),
    },
    byActor,
    byProvider: providerRows.map((row) => {
      const count = asNumber(row.conversions)
      return {
        provider: row.provider.trim() ? row.provider : "unknown",
        conversions: count,
        share: providerTotal > 0 ? count / providerTotal : 0,
      }
    }),
    byLanding: landingRows.map((row) => ({
      path: row.path || "/",
      conversions: asNumber(row.conversions),
      actorType: row.actorType || "unknown",
    })),
    journeys: journeyRows.map((row) => ({
      journeyId: row.journeyId || row.sessionId,
      sessionKind: row.sessionKind,
      actorType: row.actorType || "unknown",
      actorProvider: row.actorProvider.trim() ? row.actorProvider : "unknown",
      landingPath: row.landingPath || "/",
      eventName: row.eventName,
      confidence: associationConfidence({
        journeyId: row.rawJourneyId,
        sessionId: row.sessionId,
        taskId: row.taskId,
        sessionKind: row.sessionKind,
      }),
      conversions: asNumber(row.conversions),
    })),
    trends: trendRows.map((row) => ({
      bucket: asNumber(row.bucket),
      conversions: asNumber(row.conversions),
    })),
  }
}

export type TrafficGoalRow = {
  id: string
  kind: ConversionKind
  label: string
  match: string
  uniques: number
  total: number
  conversionRate: number | null
}

export async function loadTrafficGoals(
  db: Database,
  siteId: string,
  range: StatsRange,
  visitors: number
): Promise<TrafficGoalRow[]> {
  const definitions = await listConversionDefinitions(db, siteId)
  if (definitions.length === 0) return []

  const rows = await Promise.all(
    definitions.map(async (definition) => {
      const match = conversionMatchCondition([definition])
      if (!match) {
        return {
          id: definition.id,
          kind: definition.kind,
          label: definition.label,
          match:
            definition.kind === "page"
              ? definition.pathPattern
              : definition.eventName,
          uniques: 0,
          total: 0,
          conversionRate: null as number | null,
        }
      }
      const [totals] = await db
        .select({
          total: sql<number>`count(*)`,
          uniques: sql<number>`count(distinct ${event.visitorId})`,
        })
        .from(event)
        .where(and(eventRangeWhere(siteId, range), match))
      const total = asNumber(totals?.total)
      const uniques = asNumber(totals?.uniques)
      return {
        id: definition.id,
        kind: definition.kind,
        label: definition.label,
        match:
          definition.kind === "page"
            ? definition.pathPattern
            : definition.eventName,
        uniques,
        total,
        conversionRate: visitors > 0 ? uniques / visitors : null,
      }
    })
  )

  return rows.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label))
}

export async function loadGoalSeries(
  db: Database,
  siteId: string,
  range: StatsRange,
  match: SQL,
  timeZone?: string
) {
  const bucket = bucketSql(range.grain, timeZone)
  const rows = await db
    .select({
      bucket,
      views: sql<number>`count(*)`,
      visitors: sql<number>`count(distinct ${event.visitorId})`,
    })
    .from(event)
    .where(and(eventRangeWhere(siteId, range), match))
    .groupBy(bucket)
    .orderBy(asc(bucket))

  return rows.map((row) => ({
    bucket: asNumber(row.bucket),
    series: "",
    views: asNumber(row.views),
    visitors: asNumber(row.visitors),
    sessions: 0,
  }))
}

function goalVisitorSelect(siteId: string, range: StatsRange, match: SQL) {
  return sql`(
    select ${event.visitorId}
    from ${event}
    where ${and(eventRangeWhere(siteId, range), match)}
  )`
}

export function goalVisitorCondition(
  siteId: string,
  range: StatsRange,
  match: SQL
): SQL {
  return sql`${event.visitorId} in ${goalVisitorSelect(siteId, range, match)}`
}

export function goalVisitorExcludedCondition(
  siteId: string,
  range: StatsRange,
  match: SQL
): SQL {
  return sql`${event.visitorId} not in ${goalVisitorSelect(siteId, range, match)}`
}
