import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from "@tanstack/react-query"

import { api, requireJson } from "@lib/api"

import { defaultPanelBreakdowns, type Breakdown } from "./lib/panels"
import {
  filtersFromSearch,
  liveTickMs,
  rangeFromSearch,
  type Grain,
  type StatsFilters,
  type StatsSearch,
} from "./lib/search"

export type { StatsFilters }

export type Site = {
  id: string
  name: string
  domain: string
  createdAt: number
  revokedAt: number | null
  hasServerKey?: boolean
}

export function matchSite(sites: Site[], key: string) {
  const matches = sites.filter(
    (site) => site.domain === key || site.id === key
  )
  return matches.find((site) => site.revokedAt === null) ?? matches[0]
}

export type StatsPoint = {
  bucket: number | null
  series: string
  views: number
  visitors: number
  sessions: number
}

export type SiteStats = {
  site: {
    id: string
    name: string
    domain: string
    revokedAt: number | null
  }
  views: number
  visitors: number
  sessions: number
  bounceRate: number
  viewsPerVisit: number
  hasEvents: boolean
  truncated: boolean
  points: StatsPoint[]
}

export type StatsRange = {
  start: string
  end: string
  grain: Grain
  tz?: string
}

export type ActorsAnalytics = {
  site: {
    id: string
    name: string
    domain: string
    revokedAt: number | null
  }
  range: {
    start: number
    end: number
    grain: Grain
  }
  overview: Array<{
    actorType: "human" | "agent" | "crawler" | "bot" | "unknown"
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
  }>
  providers: Array<{
    provider: string
    events: number
    pageviews: number
    journeys: number
    visitors: number | null
    share: number
    actorTypes: Array<"human" | "agent" | "crawler" | "bot" | "unknown">
    previous: {
      events: number
      pageviews: number
      journeys: number
    }
  }>
  pages: Array<{
    path: string
    humanPageviews: number
    agentPageviews: number
    crawlerPageviews: number
    botPageviews: number
    unknownPageviews: number
    journeys: number
    providers: Array<{ provider: string; pageviews: number }>
  }>
  journeys: {
    landings: Array<{
      path: string
      actorType: "human" | "agent" | "crawler" | "bot" | "unknown"
      journeys: number
    }>
    exits: Array<{
      path: string
      actorType: "human" | "agent" | "crawler" | "bot" | "unknown"
      journeys: number
    }>
    paths: Array<{
      entryPath: string
      exitPath: string
      actorType: "human" | "agent" | "crawler" | "bot" | "unknown"
      sessionKind: string
      journeys: number
    }>
    summaries: Array<{
      actorType: "human" | "agent" | "crawler" | "bot" | "unknown"
      sessionKind: string
      journeys: number
      pagesPerJourney: number | null
      averageDurationMs: number | null
      completed: number | null
      abandoned: number | null
    }>
  }
  comparison: {
    human: {
      pageviews: number
      journeys: number
      pagesPerJourney: number | null
      averageDurationMs: number | null
      customEvents: number
      conversions: number | null
      revenueAttributed: null
    }
    agent: {
      pageviews: number
      journeys: number
      pagesPerJourney: number | null
      averageDurationMs: number | null
      customEvents: number
      conversions: number | null
      revenueAttributed: null
    }
    crawler: {
      pageviews: number
      journeys: number
      pagesPerJourney: number | null
      averageDurationMs: number | null
      customEvents: number
      conversions: number | null
      revenueAttributed: null
    }
  }
  totals: {
    events: number
    pageviews: number
  }
  conversions: ConversionsAnalytics
  limitations: string[]
}

export type ConversionDefinition = {
  id: string
  eventName: string
  label: string
  createdAt: number
}

export type ConversionsAnalytics = {
  configured: boolean
  definitions: ConversionDefinition[]
  overview: {
    conversions: number
    previousConversions: number
    eligibleJourneys: number
    previousEligibleJourneys: number
    conversionRate: number | null
    previousConversionRate: number | null
  } | null
  byActor: Array<{
    actorType: string
    conversions: number
    eligibleJourneys: number | null
    conversionRate: number | null
  }>
  byProvider: Array<{
    provider: string
    conversions: number
    share: number
  }>
  byLanding: Array<{
    path: string
    conversions: number
    actorType: string
  }>
  journeys: Array<{
    journeyId: string
    sessionKind: string
    actorType: string
    actorProvider: string
    landingPath: string
    eventName: string
    confidence: string
    conversions: number
  }>
  trends: Array<{
    bucket: number
    conversions: number
  }>
  revenueAttributed: null
  limitations: string[]
}

type StatsQuery = {
  range: StatsRange
  filters: StatsFilters
  includeBots: boolean
}

const statsStaleMs = 30_000

export type SiteSummary = {
  siteId: string
  visitors: number
  previousVisitors: number
  mrr: { currency: string; value: number; previous: number } | null
}

export function sitesSummaryQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ["sites-summary", slug] as const,
    queryFn: async () =>
      (
        await requireJson<{ sites: SiteSummary[] }>(
          await api.workspaces[":slug"].sites.summary.$get({
            param: { slug },
          }),
          "sites"
        )
      ).sites,
    staleTime: statsStaleMs,
  })
}

export function sitesQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ["sites", slug] as const,
    queryFn: async () =>
      requireJson<{ sites: Site[] }>(
        await api.workspaces[":slug"].sites.$get({
          param: { slug },
        }),
        "sites"
      ),
  })
}

export function rangeQuery(range: StatsRange, filters: StatsFilters) {
  return {
    start: range.start,
    end: range.end,
    ...(range.tz ? { tz: range.tz } : {}),
    ...filters,
    ...(filters.simulation_id ? { simulated: "1" as const } : {}),
  }
}

export function siteStatsQueryOptions(
  slug: string,
  siteId: string,
  breakdown: Breakdown | undefined,
  range: StatsRange,
  filters: StatsFilters = {},
  includeBots = false
) {
  return queryOptions({
    queryKey: [
      "site-stats",
      slug,
      siteId,
      breakdown ?? "total",
      range,
      filters,
      includeBots,
    ] as const,
    queryFn: async () =>
      requireJson<SiteStats>(
        await api.workspaces[":slug"].sites[":siteId"].stats.$get({
          param: { slug, siteId },
          query: {
            ...rangeQuery(range, filters),
            grain: range.grain,
            ...(breakdown ? { breakdown } : {}),
            ...(includeBots && !filters.actor ? { bots: "1" as const } : {}),
          },
        }),
        "views"
      ),
    staleTime: statsStaleMs,
    placeholderData: keepPreviousData,
  })
}

export function actorsAnalyticsQueryOptions(
  slug: string,
  siteId: string,
  range: StatsRange,
  filters: StatsFilters = {}
) {
  return queryOptions({
    queryKey: ["site-actors", slug, siteId, range, filters] as const,
    queryFn: async () =>
      requireJson<ActorsAnalytics>(
        await api.workspaces[":slug"].sites[":siteId"].actors.$get({
          param: { slug, siteId },
          query: {
            start: range.start,
            end: range.end,
            grain: range.grain,
            ...(range.tz ? { tz: range.tz } : {}),
            ...(filters.simulation_id
              ? {
                  simulation_id: filters.simulation_id,
                  simulated: "1" as const,
                }
              : {}),
          },
        }),
        "overview"
      ),
    staleTime: statsStaleMs,
    placeholderData: keepPreviousData,
  })
}

export function conversionDefinitionsQueryOptions(
  slug: string,
  siteId: string
) {
  return queryOptions({
    queryKey: ["site-conversions", slug, siteId] as const,
    queryFn: async () =>
      requireJson<{
        definitions: ConversionDefinition[]
        suggested: Array<{ eventName: string; label: string }>
      }>(
        await api.workspaces[":slug"].sites[":siteId"].conversions.$get({
          param: { slug, siteId },
        }),
        "definitions"
      ),
    staleTime: "static",
  })
}

export async function createConversionDefinition(
  slug: string,
  siteId: string,
  body: { eventName: string; label: string }
) {
  const response = await api.workspaces[":slug"].sites[":siteId"].conversions.$post(
    {
      param: { slug, siteId },
      json: body,
    }
  )
  if (response.status === 403) {
    throw new Error("You cannot manage conversions.")
  }
  if (response.status === 409) {
    throw new Error("That conversion event is already defined.")
  }
  if (response.status === 400) {
    throw new Error("That event name cannot be a conversion.")
  }
  if (!response.ok) {
    throw new Error("Could not add the conversion.")
  }
  return requireJson<{ definition: ConversionDefinition }>(
    response,
    "definition"
  )
}

export async function deleteConversionDefinition(
  slug: string,
  siteId: string,
  conversionId: string
) {
  const response = await api.workspaces[":slug"].sites[":siteId"].conversions[
    ":conversionId"
  ].$delete({
    param: { slug, siteId, conversionId },
  })
  if (response.status === 403) {
    throw new Error("You cannot manage conversions.")
  }
  if (response.status === 404) {
    throw new Error("Conversion not found.")
  }
  if (!response.ok) {
    throw new Error("Could not remove the conversion.")
  }
}

export async function updateConversionDefinition(
  slug: string,
  siteId: string,
  conversionId: string,
  body: { label: string }
) {
  const response = await api.workspaces[":slug"].sites[":siteId"].conversions[
    ":conversionId"
  ].$patch({
    param: { slug, siteId, conversionId },
    json: body,
  })
  if (response.status === 403) {
    throw new Error("You cannot manage conversions.")
  }
  if (response.status === 404) {
    throw new Error("Conversion not found.")
  }
  if (!response.ok) {
    throw new Error("Could not update the conversion.")
  }
  return requireJson<{ definition: ConversionDefinition }>(
    response,
    "definition"
  )
}

export async function createSite(
  slug: string,
  body: { name: string; domain: string }
) {
  const response = await api.workspaces[":slug"].sites.$post({
    param: { slug },
    json: body,
  })
  if (response.status === 403) {
    throw new Error("You cannot add a site.")
  }
  if (!response.ok) {
    throw new Error("Could not add the site.")
  }
  return requireJson<{ site: Site; writeKey: string; serverKey: string }>(
    response,
    "site"
  )
}

export async function replaceServerKey(slug: string, siteId: string) {
  const response = await api.workspaces[":slug"].sites[":siteId"][
    "server-key"
  ].$post({
    param: { slug, siteId },
  })
  if (response.status === 403) {
    throw new Error("You cannot replace this server key.")
  }
  if (response.status === 409) {
    throw new Error("This site is revoked.")
  }
  if (!response.ok) {
    throw new Error("Could not replace the server key.")
  }
  return requireJson<{ site: Site; serverKey: string }>(response, "serverKey")
}

export async function revokeServerKey(slug: string, siteId: string) {
  const response = await api.workspaces[":slug"].sites[":siteId"][
    "server-key"
  ].$delete({
    param: { slug, siteId },
  })
  if (response.status === 403) {
    throw new Error("You cannot revoke this server key.")
  }
  if (response.status === 409) {
    throw new Error("This site is revoked.")
  }
  if (!response.ok) {
    throw new Error("Could not revoke the server key.")
  }
  return requireJson<{ site: Site }>(response, "site")
}

export async function replaceWriteKey(slug: string, siteId: string) {
  const response = await api.workspaces[":slug"].sites[":siteId"][
    "write-key"
  ].$post({
    param: { slug, siteId },
  })
  if (response.status === 403) {
    throw new Error("You cannot replace this write key.")
  }
  if (response.status === 409) {
    throw new Error("This site is revoked.")
  }
  if (!response.ok) {
    throw new Error("Could not replace the write key.")
  }
  return requireJson<{ site: Site; writeKey: string }>(response, "writeKey")
}

export async function updateSite(
  slug: string,
  siteId: string,
  body: { name?: string; domain?: string }
) {
  const response = await api.workspaces[":slug"].sites[":siteId"].$patch({
    param: { slug, siteId },
    json: body,
  })
  if (response.status === 403) {
    throw new Error("You cannot edit this site.")
  }
  if (!response.ok) {
    throw new Error("Could not save the site.")
  }
  return requireJson<{ site: Site }>(response, "site")
}

export async function deleteSite(slug: string, siteId: string) {
  const response = await api.workspaces[":slug"].sites[":siteId"].$delete({
    param: { slug, siteId },
  })
  if (response.status === 403) {
    throw new Error("You cannot delete this site.")
  }
  if (!response.ok) {
    throw new Error("Could not delete the site.")
  }
}

export async function revokeSite(slug: string, siteId: string) {
  const response = await api.workspaces[":slug"].sites[":siteId"].revoke.$post({
    param: { slug, siteId },
  })
  if (response.status === 403) {
    throw new Error("You cannot revoke this site.")
  }
  if (!response.ok) {
    throw new Error("Could not revoke the site.")
  }
  return requireJson<{ site: Site }>(response, "site")
}

export type SiteSetup = {
  firstPageviewAt: number | null
  firstPageviewPath: string | null
  lastPageviewAt: number | null
  signups: number
  firstIdentifyAt: number | null
  lastIdentifyAt: number | null
  linkedCustomers: number
}

export function siteSetupQueryOptions(slug: string, siteId: string) {
  return queryOptions({
    queryKey: ["site-setup", slug, siteId] as const,
    queryFn: async () =>
      requireJson<{ setup: SiteSetup }>(
        await api.workspaces[":slug"].sites[":siteId"].setup.$get({
          param: { slug, siteId },
        }),
        "setup"
      ),
  })
}

export async function simulateSiteViews(slug: string, siteId: string) {
  const response = await api.workspaces[":slug"].sites[
    ":siteId"
  ].simulate.$post({
    param: { slug, siteId },
  })
  if (response.status === 404) {
    throw new Error("Simulate is only available in development.")
  }
  if (response.status === 409) {
    throw new Error("This site is revoked.")
  }
  if (!response.ok) {
    throw new Error("Could not simulate views.")
  }
  return requireJson<{ inserted: number; signups: number; customers: number }>(
    response,
    "inserted"
  )
}

export type PlaygroundAction = {
  type: string
  path?: string
  selector?: string
  text?: string
  value?: string
  ms?: number
  name?: string
  note?: string
}

export type PlaygroundScenario = {
  id: string
  name: string
  description: string
  mode: "human" | "browser_agent" | "crawler" | "server"
  initialPath: string
  actionCount: number
  actions?: PlaygroundAction[]
  expected: {
    minEvents?: number
    minPageviews?: number
    hasJourney?: boolean
    journeyCount?: number
    eventNames?: string[]
    actorType?: string
    actorProvider?: string
    conversionEvent?: string
    conversionRequired?: boolean
    notes: string[]
  }
}

export type PlaygroundCheck = {
  name: string
  expected: string
  actual: string
  verdict: "passed" | "failed" | "warning" | "not_applicable"
}

export type PlaygroundDiagnostic = {
  stage: string
  level: "error" | "warning" | "info"
  message: string
  at?: number
}

export type PlaygroundTimelineEvent = {
  id: string
  timestamp: number
  name: string
  path: string
  actorType: string
  actorProvider: string
  sessionId: string
  journeyId: string
  taskId: string
  sessionKind: string
  ingestChannel: string
  visitorId: string
  browser: string
  device: string
  os: string
  referrerHost: string
  country: string
  city: string
  properties: Array<{ key: string; value: string }>
  collectionStatus: "stored"
}

export type PlaygroundSimulation = {
  id: string
  siteId: string
  siteDomain?: string
  mode: PlaygroundScenario["mode"]
  scenarioId: string
  scenarioName: string
  scenarioDescription: string
  actions?: PlaygroundAction[]
  runs: number
  speedMs: number
  baseUrl?: string
  status: "queued" | "running" | "completed" | "failed" | "stopped"
  currentAction: string
  pagesVisited: string[]
  eventsGenerated: number
  errors: string[]
  diagnostics: PlaygroundDiagnostic[]
  result: {
    eventsGenerated?: number
    pageviews?: number
    journeys?: number
    pagesVisited?: string[]
    conversions?: number
    actorType?: string
    actorProvider?: string
    eventNames?: string[]
    errors?: string[]
    diagnostics?: PlaygroundDiagnostic[]
    checks?: PlaygroundCheck[]
    expectedNotes?: string[]
    failedChecks?: number
    inspectPath?: string
  } | null
  expected: PlaygroundScenario["expected"] | null
  actorType?: string | null
  actorProvider?: string | null
  pageviews?: number | null
  journeys?: number | null
  startedAt: number | null
  completedAt: number | null
  createdAt: number
  needsRunner: boolean
  runnerToken?: string
  runnerClaimed?: boolean
  runnerExpiresAt?: number | null
}

export function playgroundScenariosQueryOptions(slug: string, siteId: string) {
  return queryOptions({
    queryKey: ["playground-scenarios", slug, siteId] as const,
    queryFn: async () =>
      requireJson<{ scenarios: PlaygroundScenario[] }>(
        await api.workspaces[":slug"].sites[":siteId"].simulations.scenarios.$get(
          {
            param: { slug, siteId },
          }
        ),
        "scenarios"
      ),
  })
}

export function playgroundSimulationsQueryOptions(
  slug: string,
  siteId: string
) {
  return queryOptions({
    queryKey: ["playground-simulations", slug, siteId] as const,
    queryFn: async () =>
      requireJson<{ simulations: PlaygroundSimulation[] }>(
        await api.workspaces[":slug"].sites[":siteId"].simulations.$get({
          param: { slug, siteId },
        }),
        "simulations"
      ),
    refetchInterval: (query) => {
      const rows = query.state.data?.simulations ?? []
      return rows.some(
        (row) => row.status === "queued" || row.status === "running"
      )
        ? 1_500
        : false
    },
  })
}

export async function startPlaygroundSimulation(
  slug: string,
  siteId: string,
  input: {
    scenarioId?: string
    directions?: string
    mode?: "human" | "browser_agent"
    runs: number
    speedMs: number
    baseUrl?: string
  }
) {
  const response = await api.workspaces[":slug"].sites[
    ":siteId"
  ].simulations.$post({
    param: { slug, siteId },
    json: input,
  })
  if (response.status === 404) {
    throw new Error("Playground is only available in development.")
  }
  if (response.status === 409) {
    throw new Error("This site is revoked.")
  }
  if (response.status === 400) {
    const payload = (await response.json().catch(() => null)) as {
      message?: string
    } | null
    throw new Error(payload?.message || "Invalid scenario or directions.")
  }
  if (!response.ok) {
    throw new Error("Could not start simulation.")
  }
  return requireJson<{
    simulation: PlaygroundSimulation
    baseUrl: string
  }>(response, "simulation")
}

export async function stopPlaygroundSimulation(
  slug: string,
  siteId: string,
  simulationId: string
) {
  const response = await api.workspaces[":slug"].sites[
    ":siteId"
  ].simulations[":simulationId"].stop.$post({
    param: { slug, siteId, simulationId },
  })
  if (!response.ok) {
    throw new Error("Could not stop simulation.")
  }
  return requireJson<{ simulation: PlaygroundSimulation }>(
    response,
    "simulation"
  )
}

export function playgroundSimulationQueryOptions(
  slug: string,
  siteId: string,
  simulationId: string
) {
  return queryOptions({
    queryKey: ["playground-simulation", slug, siteId, simulationId] as const,
    queryFn: async () =>
      requireJson<{
        simulation: PlaygroundSimulation
        timeline: PlaygroundTimelineEvent[]
        site: { id: string; name: string; domain: string }
      }>(
        await api.workspaces[":slug"].sites[":siteId"].simulations[
          ":simulationId"
        ].$get({
          param: { slug, siteId, simulationId },
        }),
        "simulation"
      ),
    refetchInterval: (query) => {
      const status = query.state.data?.simulation.status
      return status === "queued" || status === "running" ? 1_500 : false
    },
  })
}

export async function rerunPlaygroundSimulation(
  slug: string,
  siteId: string,
  simulationId: string
) {
  const response = await api.workspaces[":slug"].sites[
    ":siteId"
  ].simulations[":simulationId"].rerun.$post({
    param: { slug, siteId, simulationId },
  })
  if (!response.ok) {
    throw new Error("Could not rerun simulation.")
  }
  return requireJson<{
    simulation: PlaygroundSimulation
    baseUrl: string
    previousSimulationId: string
  }>(response, "simulation")
}

export function statsQueryFromSearch(search: StatsSearch): StatsQuery {
  const range = rangeFromSearch(search)
  const actor = search.actor
  const includeBots =
    Boolean(search.bots) ||
    actor === "all" ||
    (actor !== undefined && actor !== "human")
  return {
    range: { ...range, tz: search.tz },
    filters: filtersFromSearch(search),
    includeBots,
  }
}

export function previousStatsRange(range: StatsRange): StatsRange {
  const startMs = Date.parse(range.start)
  const endMs = Date.parse(range.end)
  const duration = Math.max(0, endMs - startMs)
  return {
    start: new Date(startMs - duration).toISOString(),
    end: new Date(startMs).toISOString(),
    grain: range.grain,
    tz: range.tz,
  }
}

export function changePercent(
  current: number,
  previous: number
): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null
  if (previous === 0) return current === 0 ? 0 : null
  if (previous < 0) return null
  return Math.round(((current - previous) / previous) * 100)
}

export async function preloadSiteStats(
  queryClient: QueryClient,
  slug: string,
  siteId: string,
  search: StatsSearch
) {
  const { range, filters, includeBots } = statsQueryFromSearch(search)
  const previous = previousStatsRange(range)
  await Promise.all([
    queryClient.query(
      siteStatsQueryOptions(
        slug,
        siteId,
        undefined,
        range,
        filters,
        includeBots
      )
    ),
    queryClient.query(
      siteStatsQueryOptions(
        slug,
        siteId,
        undefined,
        previous,
        filters,
        includeBots
      )
    ),
    ...defaultPanelBreakdowns.map((breakdown) =>
      queryClient.query(
        siteStatsQueryOptions(
          slug,
          siteId,
          breakdown,
          range,
          filters,
          includeBots
        )
      )
    ),
  ])
}

export function siteOnlineQueryOptions(slug: string, siteId: string) {
  return queryOptions({
    queryKey: ["site-online", slug, siteId] as const,
    queryFn: async () =>
      requireJson<{ online: number }>(
        await api.workspaces[":slug"].sites[":siteId"].online.$get({
          param: { slug, siteId },
        }),
        "online"
      ),
    refetchInterval: liveTickMs,
    refetchIntervalInBackground: false,
  })
}

export const activityTypes = ["all", "pageviews", "signups", "revenue"] as const

export type ActivityType = (typeof activityTypes)[number]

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
  | {
      kind: "revenue"
      id: string
      at: number
      movement: "new" | "expansion" | "contraction" | "churn" | "reactivation"
      amount: number
      mrrAfter: number
      currency: string
      customer: string
      firstSource: string | null
      firstSeenAt: number | null
    }

type ActivityPage = { items: ActivityItem[]; nextBefore: number | null }

export function activityQueryOptions(
  slug: string,
  siteId: string,
  type: ActivityType,
  range: StatsRange,
  filters: StatsFilters,
  includeBots: boolean
) {
  return infiniteQueryOptions({
    queryKey: [
      "activity",
      slug,
      siteId,
      type,
      range,
      filters,
      includeBots,
    ] as const,
    queryFn: async ({ pageParam }) =>
      (
        await requireJson<{ activity: ActivityPage }>(
          await api.workspaces[":slug"].sites[":siteId"].activity.$get({
            param: { slug, siteId },
            query: {
              ...rangeQuery(range, filters),
              type,
              ...(includeBots && !filters.actor
                ? { bots: "1" as const }
                : {}),
              ...(pageParam === null ? {} : { before: String(pageParam) }),
            },
          }),
          "activity"
        )
      ).activity,
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.nextBefore,
    staleTime: statsStaleMs,
  })
}

export type SessionRecording = {
  id: string
  sessionId: string
  visitorId?: string
  journeyId?: string
  actorType: string
  actorProvider?: string
  sessionKind: string
  simulationId?: string
  status: "recording" | "completed" | "incomplete" | "failed"
  startedAt: number
  endedAt?: number
  durationMs: number
  chunkCount: number
  byteSize: number
  entryPath?: string
  retentionDays: number
}

export type SessionRecordingList = {
  recordings: SessionRecording[]
  nextCursor?: string
}

export function recordingsQueryOptions(
  slug: string,
  siteId: string,
  filters?: {
    sessionId?: string
    journeyId?: string
    simulationId?: string
    actorType?: "human" | "agent" | "crawler"
  }
) {
  return infiniteQueryOptions({
    queryKey: ["recordings", slug, siteId, filters ?? {}] as const,
    queryFn: async ({ pageParam }) =>
      requireJson<SessionRecordingList>(
        await api.workspaces[":slug"].sites[":siteId"].recordings.$get({
          param: { slug, siteId },
          query: {
            ...(filters?.sessionId ? { sessionId: filters.sessionId } : {}),
            ...(filters?.journeyId ? { journeyId: filters.journeyId } : {}),
            ...(filters?.simulationId
              ? { simulationId: filters.simulationId }
              : {}),
            ...(filters?.actorType ? { actorType: filters.actorType } : {}),
            ...(pageParam ? { cursor: pageParam } : {}),
            limit: "20",
          },
        }),
        "recordings"
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: statsStaleMs,
  })
}

export function recordingDetailQueryOptions(
  slug: string,
  siteId: string,
  recordingId: string
) {
  return queryOptions({
    queryKey: ["recording", slug, siteId, recordingId] as const,
    queryFn: async () =>
      requireJson<{
        recording: SessionRecording
        chunks: Array<{
          seq: number
          byteSize: number
          eventCount: number
          startedAt: number
          endedAt: number
        }>
      }>(
        await api.workspaces[":slug"].sites[":siteId"].recordings[
          ":recordingId"
        ].$get({
          param: { slug, siteId, recordingId },
        }),
        "recording"
      ),
    staleTime: statsStaleMs,
  })
}

export async function fetchRecordingEvents(
  slug: string,
  siteId: string,
  recordingId: string
) {
  const events: unknown[] = []
  let fromSeq = 0
  for (let i = 0; i < 100; i += 1) {
    const page = await requireJson<{
      events: unknown[]
      nextSeq?: number
      complete: boolean
    }>(
      await api.workspaces[":slug"].sites[":siteId"].recordings[
        ":recordingId"
      ].events.$get({
        param: { slug, siteId, recordingId },
        query: { fromSeq: String(fromSeq), limit: "20" },
      }),
      "events"
    )
    events.push(...page.events)
    if (page.complete || page.nextSeq === undefined) break
    fromSeq = page.nextSeq
  }
  return events
}

export async function deleteRecording(
  slug: string,
  siteId: string,
  recordingId: string
) {
  const response = await api.workspaces[":slug"].sites[":siteId"].recordings[
    ":recordingId"
  ].$delete({
    param: { slug, siteId, recordingId },
  })
  if (!response.ok) throw new Error("Could not delete recording.")
  return requireJson<{ ok: true }>(response, "ok")
}

export type HeatmapPageRow = {
  path: string
  clicks: number
  scrollEvents: number
  sessions: number
  lastAt: number
}

export type ClickHeatmap = {
  path: string
  clicks: number
  sessions: number
  plotted: number
  plottedSessions: number
  excluded: number
  truncated: boolean
  grid: {
    width: number
    height: number
    cells: Array<{ x: number; y: number; count: number; weight: number }>
  }
  page: { docWidth: number | null; docHeight: number | null }
  elements: Array<{
    tag: string
    id?: string
    cls?: string
    label?: string
    count: number
    sessions: number
    sources: Record<string, number>
  }>
  byActor: Array<{
    actorType: string
    clicks: number
    plotted: number
    sessions: number
  }>
  byProvider: Array<{
    provider: string
    clicks: number
    plotted: number
    sessions: number
  }>
}

export type ScrollHeatmap = {
  path: string
  sessions: number
  events: number
  truncated: boolean
  averageDepth: number | null
  medianDepth: number | null
  milestones: Array<{ depth: number; sessions: number; rate: number }>
  distribution: Array<{ depth: number; sessions: number; rate: number }>
  byActor: Array<{
    actorType: string
    sessions: number
    averageDepth: number | null
    medianDepth: number | null
    milestones: Array<{ depth: number; sessions: number; rate: number }>
  }>
}

export type HeatmapActorType =
  | "human"
  | "agent"
  | "bot"
  | "crawler"
  | "unknown"

export type HeatmapFilters = StatsFilters & {
  actor_type?: HeatmapActorType
  actor_provider?: string
}

function heatmapQuery(
  range: StatsRange,
  filters: HeatmapFilters,
  path?: string
) {
  return {
    start: range.start,
    end: range.end,
    ...(range.tz ? { tz: range.tz } : {}),
    ...(path ? { path } : {}),
    ...(filters.device ? { device: filters.device } : {}),
    ...(filters.simulation_id
      ? { simulation_id: filters.simulation_id, simulated: "1" as const }
      : {}),
    ...(filters.actor_type ? { actor_type: filters.actor_type } : {}),
    ...(filters.actor_provider
      ? { actor_provider: filters.actor_provider }
      : {}),
  }
}

export function heatmapPagesQueryOptions(
  slug: string,
  siteId: string,
  range: StatsRange,
  filters: HeatmapFilters = {}
) {
  return queryOptions({
    queryKey: ["heatmap-pages", slug, siteId, range, filters] as const,
    queryFn: async () =>
      requireJson<{ pages: HeatmapPageRow[] }>(
        await api.workspaces[":slug"].sites[":siteId"].heatmaps.pages.$get({
          param: { slug, siteId },
          query: heatmapQuery(range, filters),
        }),
        "pages"
      ),
    staleTime: statsStaleMs,
    placeholderData: keepPreviousData,
  })
}

export function clickHeatmapQueryOptions(
  slug: string,
  siteId: string,
  range: StatsRange,
  path: string,
  filters: HeatmapFilters = {}
) {
  return queryOptions({
    queryKey: ["heatmap-clicks", slug, siteId, range, path, filters] as const,
    queryFn: async () =>
      requireJson<{ heatmap: ClickHeatmap }>(
        await api.workspaces[":slug"].sites[":siteId"].heatmaps.clicks.$get({
          param: { slug, siteId },
          query: heatmapQuery(range, filters, path),
        }),
        "heatmap"
      ),
    enabled: Boolean(path),
    staleTime: statsStaleMs,
    placeholderData: keepPreviousData,
  })
}

export function scrollHeatmapQueryOptions(
  slug: string,
  siteId: string,
  range: StatsRange,
  path: string,
  filters: HeatmapFilters = {}
) {
  return queryOptions({
    queryKey: ["heatmap-scroll", slug, siteId, range, path, filters] as const,
    queryFn: async () =>
      requireJson<{ heatmap: ScrollHeatmap }>(
        await api.workspaces[":slug"].sites[":siteId"].heatmaps.scroll.$get({
          param: { slug, siteId },
          query: heatmapQuery(range, filters, path),
        }),
        "heatmap"
      ),
    enabled: Boolean(path),
    staleTime: statsStaleMs,
    placeholderData: keepPreviousData,
  })
}
