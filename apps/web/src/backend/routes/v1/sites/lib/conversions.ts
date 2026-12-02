import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import {
  analyticsSession,
  event,
  siteConversion,
} from "../../../../db/schema"
import type { Database } from "../../../../lib/db"

import {
  eventRangeWhere,
  sessionRangeWhere,
  systemEventNames,
  type SimulationScope,
} from "./range"
import { asNumber, type StatsRange } from "./stats"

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
  eventName: string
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
  revenueAttributed: null
  limitations: string[]
}

export function isReservedConversionName(name: string) {
  return (systemEventNames as readonly string[]).includes(name)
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
      eventName: siteConversion.eventName,
      label: siteConversion.label,
      createdAt: siteConversion.createdAt,
    })
    .from(siteConversion)
    .where(eq(siteConversion.siteId, siteId))
    .orderBy(asc(siteConversion.createdAt))

  return rows.map((row) => ({
    id: row.id,
    eventName: row.eventName,
    label: row.label,
    createdAt: row.createdAt,
  }))
}

async function loadEligibleJourneyCounts(
  db: Database,
  siteId: string,
  range: StatsRange,
  scope: SimulationScope = {}
) {
  return db
    .select({
      actorType: analyticsSession.actorType,
      journeys: sql<number>`count(*)`,
    })
    .from(analyticsSession)
    .where(
      and(
        sessionRangeWhere(siteId, range, scope),
        inArray(analyticsSession.sessionKind, [...eligibleSessionKinds])
      )
    )
    .groupBy(analyticsSession.actorType)
}

export async function loadConversionsAnalytics(
  db: Database,
  siteId: string,
  range: StatsRange,
  previous: StatsRange,
  scope: SimulationScope = {}
): Promise<ConversionsAnalytics> {
  const definitions = await listConversionDefinitions(db, siteId)
  const limitations = [
    "Conversions only count events whose names match site conversion definitions.",
    "Eligible journeys for conversion rate are browser_human, browser_agent, and server_task sessions. Crawler visits and server_activity are excluded from the denominator.",
    "Journey association uses the event's own journey_id, session_id, or task_id. Relationships are never inferred from IP, user-agent, referrer, or the most recent session.",
    "Revenue attributed to conversions stays unavailable here. Existing human Stripe attribution on Revenue / Attribution is unchanged. Agent or crawler revenue is not invented.",
  ]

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
      revenueAttributed: null,
      limitations: [
        "Conversion tracking is not configured for this site. Add named conversion events in site settings.",
        ...limitations,
      ],
    }
  }

  const names = definitions.map((row) => row.eventName)
  const conversionWhere = (rangeValue: StatsRange) =>
    and(eventRangeWhere(siteId, rangeValue, scope), inArray(event.name, names))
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
    loadEligibleJourneyCounts(db, siteId, range, scope),
    loadEligibleJourneyCounts(db, siteId, previous, scope),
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
    revenueAttributed: null,
    limitations,
  }
}
