import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm"

import { analyticsSession, event } from "../../../../db/schema"
import type { Database } from "../../../../lib/db"

import {
  loadConversionsAnalytics,
  type ConversionsAnalytics,
} from "./conversions"
import {
  eventRangeWhere,
  sessionRangeWhere,
  systemEventNames,
  type SimulationScope,
} from "./range"
import { asNumber, type StatsRange } from "./stats"

const pageviewName = "pageview"
const actorOrder = ["human", "agent", "crawler", "bot", "unknown"] as const

const journeyKeySql = sql`${event.sessionKind} || ':' || case
  when ${event.journeyId} != '' then ${event.journeyId}
  else ${event.sessionId}
end`

export type ActorTypeKey = (typeof actorOrder)[number]

function actorLabel(value: string): ActorTypeKey {
  if (
    value === "human" ||
    value === "agent" ||
    value === "crawler" ||
    value === "bot" ||
    value === "unknown"
  ) {
    return value
  }
  return "unknown"
}

function providerLabel(value: string): string {
  const trimmed = value.trim()
  return trimmed ? trimmed : "unknown"
}

export type ActorBucket = {
  actorType: ActorTypeKey
  events: number
  pageviews: number
  visitors: number | null
  journeys: number
  share: number
  previous: {
    events: number
    pageviews: number
    visitors: number | null
    journeys: number
  }
}

export type ProviderBucket = {
  provider: string
  events: number
  pageviews: number
  journeys: number
  visitors: number | null
  share: number
  actorTypes: ActorTypeKey[]
  previous: {
    events: number
    pageviews: number
    journeys: number
  }
}

export type ActorPageRow = {
  path: string
  humanPageviews: number
  agentPageviews: number
  crawlerPageviews: number
  botPageviews: number
  unknownPageviews: number
  journeys: number
  providers: Array<{ provider: string; pageviews: number }>
}

export type JourneyEdgeRow = {
  path: string
  actorType: ActorTypeKey
  journeys: number
}

export type JourneyPathRow = {
  entryPath: string
  exitPath: string
  actorType: ActorTypeKey
  sessionKind: string
  journeys: number
}

export type JourneySummary = {
  actorType: ActorTypeKey
  sessionKind: string
  journeys: number
  pagesPerJourney: number | null
  averageDurationMs: number | null
  completed: number | null
  abandoned: number | null
}

export type ComparisonSide = {
  pageviews: number
  journeys: number
  pagesPerJourney: number | null
  averageDurationMs: number | null
  customEvents: number
  conversions: number | null
  revenueAttributed: null
}

export type ActorsAnalytics = {
  overview: ActorBucket[]
  providers: ProviderBucket[]
  pages: ActorPageRow[]
  journeys: {
    landings: JourneyEdgeRow[]
    exits: JourneyEdgeRow[]
    paths: JourneyPathRow[]
    summaries: JourneySummary[]
  }
  comparison: {
    human: ComparisonSide
    agent: ComparisonSide
    crawler: ComparisonSide
  }
  totals: {
    events: number
    pageviews: number
  }
  conversions: ConversionsAnalytics
  limitations: string[]
}

async function loadActorEventTotals(
  db: Database,
  siteId: string,
  range: StatsRange,
  scope: SimulationScope = {}
) {
  return db
    .select({
      actorType: event.actorType,
      events: sql<number>`count(*)`,
      pageviews: sql<number>`sum(case when ${event.name} = ${pageviewName} then 1 else 0 end)`,
      visitors: sql<number | null>`count(distinct case
        when ${event.actorType} = 'human' then ${event.visitorId}
        when ${event.actorType} = 'agent' and ${event.sessionKind} = 'browser_agent' then ${event.visitorId}
        else null end)`,
    })
    .from(event)
    .where(eventRangeWhere(siteId, range, scope))
    .groupBy(event.actorType)
}

async function loadActorJourneyTotals(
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
    .where(sessionRangeWhere(siteId, range, scope))
    .groupBy(analyticsSession.actorType)
}

async function loadProviderRows(
  db: Database,
  siteId: string,
  range: StatsRange,
  scope: SimulationScope = {}
) {
  return db
    .select({
      provider: event.actorProvider,
      actorType: event.actorType,
      events: sql<number>`count(*)`,
      pageviews: sql<number>`sum(case when ${event.name} = ${pageviewName} then 1 else 0 end)`,
      visitors: sql<number | null>`count(distinct case
        when ${event.actorType} = 'human' then ${event.visitorId}
        when ${event.actorType} = 'agent' and ${event.sessionKind} = 'browser_agent' then ${event.visitorId}
        else null end)`,
      journeys: sql<number>`count(distinct ${journeyKeySql})`,
    })
    .from(event)
    .where(eventRangeWhere(siteId, range, scope))
    .groupBy(event.actorProvider, event.actorType)
}

async function loadPageRows(db: Database, siteId: string, range: StatsRange, scope: SimulationScope = {}) {
  const where = and(eventRangeWhere(siteId, range, scope), eq(event.name, pageviewName))
  const [rows, journeyRows] = await Promise.all([
    db
      .select({
        path: event.path,
        actorType: event.actorType,
        provider: event.actorProvider,
        pageviews: sql<number>`count(*)`,
      })
      .from(event)
      .where(where)
      .groupBy(event.path, event.actorType, event.actorProvider)
      .limit(2000),
    db
      .select({
        path: event.path,
        journeys: sql<number>`count(distinct ${journeyKeySql})`,
      })
      .from(event)
      .where(where)
      .groupBy(event.path),
  ])

  const journeysByPath = new Map(
    journeyRows.map((row) => [row.path || "/", asNumber(row.journeys)])
  )

  const byPath = new Map<
    string,
    {
      humanPageviews: number
      agentPageviews: number
      crawlerPageviews: number
      botPageviews: number
      unknownPageviews: number
      providers: Map<string, number>
    }
  >()

  for (const row of rows) {
    const path = row.path || "/"
    const current = byPath.get(path) ?? {
      humanPageviews: 0,
      agentPageviews: 0,
      crawlerPageviews: 0,
      botPageviews: 0,
      unknownPageviews: 0,
      providers: new Map<string, number>(),
    }
    const views = asNumber(row.pageviews)
    const actor = actorLabel(row.actorType)
    switch (actor) {
      case "human":
        current.humanPageviews += views
        break
      case "agent":
        current.agentPageviews += views
        break
      case "crawler":
        current.crawlerPageviews += views
        break
      case "bot":
        current.botPageviews += views
        break
      case "unknown":
        current.unknownPageviews += views
        break
      default: {
        const exhaustive: never = actor
        void exhaustive
      }
    }
    const provider = providerLabel(row.provider)
    current.providers.set(
      provider,
      (current.providers.get(provider) ?? 0) + views
    )
    byPath.set(path, current)
  }

  return [...byPath.entries()]
    .map(([path, value]) => ({
      path,
      humanPageviews: value.humanPageviews,
      agentPageviews: value.agentPageviews,
      crawlerPageviews: value.crawlerPageviews,
      botPageviews: value.botPageviews,
      unknownPageviews: value.unknownPageviews,
      journeys: journeysByPath.get(path) ?? 0,
      providers: [...value.providers.entries()]
        .map(([provider, pageviews]) => ({ provider, pageviews }))
        .sort((a, b) => b.pageviews - a.pageviews)
        .slice(0, 5),
      totalPageviews:
        value.humanPageviews +
        value.agentPageviews +
        value.crawlerPageviews +
        value.botPageviews +
        value.unknownPageviews,
    }))
    .sort((a, b) => b.totalPageviews - a.totalPageviews)
    .slice(0, 50)
    .map(({ totalPageviews: _total, ...row }) => row)
}

async function loadJourneyAnalytics(
  db: Database,
  siteId: string,
  range: StatsRange,
  scope: SimulationScope = {}
) {
  const where = sessionRangeWhere(siteId, range, scope)
  const [landings, exits, paths, summaries] = await Promise.all([
    db
      .select({
        path: analyticsSession.landingPath,
        actorType: analyticsSession.actorType,
        journeys: sql<number>`count(*)`,
      })
      .from(analyticsSession)
      .where(and(where, ne(analyticsSession.landingPath, "")))
      .groupBy(analyticsSession.landingPath, analyticsSession.actorType)
      .orderBy(desc(sql`count(*)`))
      .limit(25),
    db
      .select({
        path: analyticsSession.exitPath,
        actorType: analyticsSession.actorType,
        journeys: sql<number>`count(*)`,
      })
      .from(analyticsSession)
      .where(and(where, ne(analyticsSession.exitPath, "")))
      .groupBy(analyticsSession.exitPath, analyticsSession.actorType)
      .orderBy(desc(sql`count(*)`))
      .limit(25),
    db
      .select({
        entryPath: analyticsSession.entryPath,
        exitPath: analyticsSession.exitPath,
        actorType: analyticsSession.actorType,
        sessionKind: analyticsSession.sessionKind,
        journeys: sql<number>`count(*)`,
      })
      .from(analyticsSession)
      .where(
        and(
          where,
          ne(analyticsSession.entryPath, ""),
          ne(analyticsSession.exitPath, "")
        )
      )
      .groupBy(
        analyticsSession.entryPath,
        analyticsSession.exitPath,
        analyticsSession.actorType,
        analyticsSession.sessionKind
      )
      .orderBy(desc(sql`count(*)`))
      .limit(25),
    db
      .select({
        actorType: analyticsSession.actorType,
        sessionKind: analyticsSession.sessionKind,
        journeys: sql<number>`count(*)`,
        pagesPerJourney: sql<number | null>`avg(${analyticsSession.pageviewCount})`,
        averageDurationMs: sql<
          number | null
        >`avg(case when ${analyticsSession.endedAt} > ${analyticsSession.startedAt} then ${analyticsSession.endedAt} - ${analyticsSession.startedAt} else null end)`,
        completed: sql<number>`sum(case when ${analyticsSession.pageviewCount} >= 2 then 1 else 0 end)`,
        abandoned: sql<number>`sum(case when ${analyticsSession.pageviewCount} <= 1 then 1 else 0 end)`,
      })
      .from(analyticsSession)
      .where(where)
      .groupBy(analyticsSession.actorType, analyticsSession.sessionKind)
      .orderBy(asc(analyticsSession.actorType), asc(analyticsSession.sessionKind)),
  ])

  return {
    landings: landings.map((row) => ({
      path: row.path,
      actorType: actorLabel(row.actorType),
      journeys: asNumber(row.journeys),
    })),
    exits: exits.map((row) => ({
      path: row.path,
      actorType: actorLabel(row.actorType),
      journeys: asNumber(row.journeys),
    })),
    paths: paths.map((row) => ({
      entryPath: row.entryPath,
      exitPath: row.exitPath,
      actorType: actorLabel(row.actorType),
      sessionKind: row.sessionKind,
      journeys: asNumber(row.journeys),
    })),
    summaries: summaries.map((row) => {
      const actorType = actorLabel(row.actorType)
      const kind = row.sessionKind
      const browserLike =
        kind === "browser_human" || kind === "browser_agent"
      return {
        actorType,
        sessionKind: kind,
        journeys: asNumber(row.journeys),
        pagesPerJourney: browserLike
          ? Number(row.pagesPerJourney ?? 0)
          : kind === "crawler_visit"
            ? Number(row.pagesPerJourney ?? 0)
            : null,
        averageDurationMs: browserLike
          ? row.averageDurationMs == null
            ? null
            : Number(row.averageDurationMs)
          : null,
        completed: browserLike ? asNumber(row.completed) : null,
        abandoned: browserLike ? asNumber(row.abandoned) : null,
      }
    }),
  }
}

async function loadComparisonSide(
  db: Database,
  siteId: string,
  range: StatsRange,
  actorType: ActorTypeKey,
  conversionNames: string[],
  scope: SimulationScope = {}
): Promise<ComparisonSide> {
  const browserLikeWhere =
    actorType === "human"
      ? eq(analyticsSession.sessionKind, "browser_human")
      : actorType === "agent"
        ? eq(analyticsSession.sessionKind, "browser_agent")
        : actorType === "crawler"
          ? eq(analyticsSession.sessionKind, "crawler_visit")
          : undefined

  const [[eventTotals], [sessionTotals], [browserTotals], [customEventTotals], [conversionTotals]] =
    await Promise.all([
      db
        .select({
          pageviews: sql<number>`sum(case when ${event.name} = ${pageviewName} then 1 else 0 end)`,
        })
        .from(event)
        .where(
          and(eventRangeWhere(siteId, range, scope), eq(event.actorType, actorType))
        ),
      db
        .select({
          journeys: sql<number>`count(*)`,
        })
        .from(analyticsSession)
        .where(
          and(
            sessionRangeWhere(siteId, range, scope),
            eq(analyticsSession.actorType, actorType)
          )
        ),
      browserLikeWhere
        ? db
            .select({
              pagesPerJourney: sql<number | null>`avg(${analyticsSession.pageviewCount})`,
              averageDurationMs: sql<
                number | null
              >`avg(case when ${analyticsSession.endedAt} > ${analyticsSession.startedAt} then ${analyticsSession.endedAt} - ${analyticsSession.startedAt} else null end)`,
            })
            .from(analyticsSession)
            .where(
              and(
                sessionRangeWhere(siteId, range, scope),
                eq(analyticsSession.actorType, actorType),
                browserLikeWhere
              )
            )
        : Promise.resolve([
            {
              pagesPerJourney: null as number | null,
              averageDurationMs: null as number | null,
            },
          ]),
      db
        .select({
          customEvents: sql<number>`count(*)`,
        })
        .from(event)
        .where(
          and(
            eventRangeWhere(siteId, range, scope),
            eq(event.actorType, actorType),
            sql`${event.name} not in (${sql.join(
              systemEventNames.map((name) => sql`${name}`),
              sql`, `
            )})`
          )
        ),
      conversionNames.length === 0
        ? Promise.resolve([{ conversions: null as number | null }])
        : db
            .select({
              conversions: sql<number | null>`count(*)`,
            })
            .from(event)
            .where(
              and(
                eventRangeWhere(siteId, range, scope),
                eq(event.actorType, actorType),
                inArray(event.name, conversionNames)
              )
            ),
    ])

  const meaningfulDuration =
    actorType === "human" || actorType === "agent"
      ? browserTotals?.averageDurationMs == null
        ? null
        : Number(browserTotals.averageDurationMs)
      : null
  const meaningfulPages =
    actorType === "human" || actorType === "agent" || actorType === "crawler"
      ? browserTotals?.pagesPerJourney == null
        ? null
        : Number(browserTotals.pagesPerJourney)
      : null

  return {
    pageviews: asNumber(eventTotals?.pageviews),
    journeys: asNumber(sessionTotals?.journeys),
    pagesPerJourney: meaningfulPages,
    averageDurationMs: meaningfulDuration,
    customEvents: asNumber(customEventTotals?.customEvents),
    conversions:
      conversionNames.length === 0
        ? null
        : asNumber(conversionTotals?.conversions),
    revenueAttributed: null,
  }
}

function foldActorBuckets(
  eventRows: Array<{
    actorType: string
    events: number
    pageviews: number
    visitors: number | null
  }>,
  journeyRows: Array<{
    actorType: string
    journeys: number
  }>
) {
  const map = new Map<
    ActorTypeKey,
    {
      events: number
      pageviews: number
      visitors: number | null
      journeys: number
    }
  >()

  for (const key of actorOrder) {
    map.set(key, {
      events: 0,
      pageviews: 0,
      visitors: key === "human" || key === "agent" ? 0 : null,
      journeys: 0,
    })
  }

  for (const row of eventRows) {
    const actorType = actorLabel(row.actorType)
    const current = map.get(actorType)!
    current.events += asNumber(row.events)
    current.pageviews += asNumber(row.pageviews)
    if (actorType === "human" || actorType === "agent") {
      current.visitors = asNumber(row.visitors)
    } else {
      current.visitors = null
    }
  }

  for (const row of journeyRows) {
    const actorType = actorLabel(row.actorType)
    map.get(actorType)!.journeys += asNumber(row.journeys)
  }

  return map
}

export async function loadActorsAnalytics(
  db: Database,
  siteId: string,
  range: StatsRange,
  previous: StatsRange,
  scope: SimulationScope = {}
): Promise<ActorsAnalytics> {
  const conversions = await loadConversionsAnalytics(
    db,
    siteId,
    range,
    previous,
    scope
  )
  const conversionNames = conversions.definitions.map((row) => row.eventName)

  const [
    currentRows,
    previousRows,
    currentJourneys,
    previousJourneys,
    providerRows,
    previousProviderRows,
    pages,
    journeys,
    human,
    agent,
    crawler,
  ] = await Promise.all([
    loadActorEventTotals(db, siteId, range, scope),
    loadActorEventTotals(db, siteId, previous, scope),
    loadActorJourneyTotals(db, siteId, range, scope),
    loadActorJourneyTotals(db, siteId, previous, scope),
    loadProviderRows(db, siteId, range, scope),
    loadProviderRows(db, siteId, previous, scope),
    loadPageRows(db, siteId, range, scope),
    loadJourneyAnalytics(db, siteId, range, scope),
    loadComparisonSide(db, siteId, range, "human", conversionNames, scope),
    loadComparisonSide(db, siteId, range, "agent", conversionNames, scope),
    loadComparisonSide(db, siteId, range, "crawler", conversionNames, scope),
  ])

  const current = foldActorBuckets(currentRows, currentJourneys)
  const prior = foldActorBuckets(previousRows, previousJourneys)
  const totalEvents = [...current.values()].reduce(
    (sum, row) => sum + row.events,
    0
  )
  const totalPageviews = [...current.values()].reduce(
    (sum, row) => sum + row.pageviews,
    0
  )

  const overview: ActorBucket[] = actorOrder.map((actorType) => {
    const row = current.get(actorType)!
    const prev = prior.get(actorType)!
    return {
      actorType,
      events: row.events,
      pageviews: row.pageviews,
      visitors: row.visitors,
      journeys: row.journeys,
      share: totalEvents > 0 ? row.events / totalEvents : 0,
      previous: {
        events: prev.events,
        pageviews: prev.pageviews,
        visitors: prev.visitors,
        journeys: prev.journeys,
      },
    }
  })

  const providerMap = new Map<
    string,
    {
      events: number
      pageviews: number
      journeys: number
      visitors: number | null
      visitorParts: number[]
      actorTypes: Set<ActorTypeKey>
    }
  >()

  for (const row of providerRows) {
    const provider = providerLabel(row.provider)
    const actorType = actorLabel(row.actorType)
    const currentProvider = providerMap.get(provider) ?? {
      events: 0,
      pageviews: 0,
      journeys: 0,
      visitors: null as number | null,
      visitorParts: [] as number[],
      actorTypes: new Set<ActorTypeKey>(),
    }
    currentProvider.events += asNumber(row.events)
    currentProvider.pageviews += asNumber(row.pageviews)
    currentProvider.journeys += asNumber(row.journeys)
    currentProvider.actorTypes.add(actorType)
    if (actorType === "human" || actorType === "agent") {
      currentProvider.visitorParts.push(asNumber(row.visitors))
    }
    providerMap.set(provider, currentProvider)
  }

  const previousProviderMap = new Map<
    string,
    { events: number; pageviews: number; journeys: number }
  >()
  for (const row of previousProviderRows) {
    const provider = providerLabel(row.provider)
    const currentProvider = previousProviderMap.get(provider) ?? {
      events: 0,
      pageviews: 0,
      journeys: 0,
    }
    currentProvider.events += asNumber(row.events)
    currentProvider.pageviews += asNumber(row.pageviews)
    currentProvider.journeys += asNumber(row.journeys)
    previousProviderMap.set(provider, currentProvider)
  }

  const providers: ProviderBucket[] = [...providerMap.entries()]
    .map(([provider, value]) => {
      const onlyNonHuman = [...value.actorTypes].every(
        (type) => type !== "human" && type !== "agent"
      )
      const prev = previousProviderMap.get(provider) ?? {
        events: 0,
        pageviews: 0,
        journeys: 0,
      }
      return {
        provider,
        events: value.events,
        pageviews: value.pageviews,
        journeys: value.journeys,
        visitors: onlyNonHuman
          ? null
          : value.visitorParts.reduce((sum, part) => sum + part, 0),
        share: totalEvents > 0 ? value.events / totalEvents : 0,
        actorTypes: [...value.actorTypes],
        previous: prev,
      }
    })
    .sort((a, b) => b.events - a.events)
    .slice(0, 50)

  return {
    overview,
    providers,
    pages,
    journeys,
    comparison: { human, agent, crawler },
    totals: { events: totalEvents, pageviews: totalPageviews },
    conversions,
    limitations: [
      "Unique visitors are only reported for human and browser-agent traffic with durable visitor ids.",
      "Crawler visit grouping is low-confidence (provider + time window) and is not browser navigation.",
      "Average duration is only reported for browser-like sessions.",
      "Revenue is not attributed to agents or crawlers in this phase; existing Stripe attribution is unchanged.",
      "Custom events are counted separately from conversions. Conversions require site-configured event names.",
      "Journey totals come from analytics_session rows (one per session kind). Event-level journey distincts are namespaced by session_kind so browser, crawler, and server units do not collapse together.",
      "Previous-period percentage changes are omitted when the prior value is zero or the metric is unavailable; actor-classification changes across periods are not adjusted.",
      ...conversions.limitations,
    ],
  }
}
