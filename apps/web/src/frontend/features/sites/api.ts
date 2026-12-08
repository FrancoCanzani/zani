import {
  infiniteQueryOptions,
  queryOptions,
  type QueryClient,
} from "@tanstack/react-query"

import { api, requireJson } from "@lib/api"

import { defaultPanelBreakdowns, type Breakdown } from "./lib/panels"
import {
  comparisonRangeFromSearch,
  filtersFromSearch,
  liveTickMs,
  rangeFromSearch,
  type Grain,
  type SiteSearch,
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
  verified?: number
  aiFetches?: number
  aiReferrals?: number
  humanVisitors?: number
  bounceRate?: number
  durationMs?: number
  actorTotal?: number
  actorHuman?: number
  actorAgent?: number
  actorCrawler?: number
  actorBot?: number
}

export type TrafficGoalRow = {
  id: string
  kind: "event" | "page"
  label: string
  match: string
  uniques: number
  total: number
  conversionRate: number | null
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
  averageDurationMs: number | null
  hasEvents: boolean
  truncated: boolean
  points: StatsPoint[]
  conversionPoints?: StatsPoint[]
  goals?: TrafficGoalRow[]
}

export type StatsRange = {
  start: string
  end: string
  grain: Grain
  tz?: string
}

export type ConversionDefinition = {
  id: string
  kind: "event" | "page"
  eventName: string
  pathPattern: string
  label: string
  createdAt: number
}

type StatsQuery = {
  range: StatsRange
  filters: StatsFilters
}

const statsStaleMs = 30_000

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

export function sitesSummaryQueryOptions(
  slug: string,
  range: SummaryRange = "7d"
) {
  return queryOptions({
    queryKey: ["sites-summary", slug, range] as const,
    queryFn: async () =>
      (
        await requireJson<{ sites: SiteSummary[] }>(
          await api.workspaces[":slug"].sites.summary.$get({
            param: { slug },
            query: { range },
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
  }
}

export function siteStatsQueryOptions(
  slug: string,
  siteId: string,
  breakdown: Breakdown | undefined,
  range: StatsRange,
  filters: StatsFilters = {}
) {
  return queryOptions({
    queryKey: [
      "site-stats",
      slug,
      siteId,
      breakdown ?? "total",
      range,
      filters,
    ] as const,
    queryFn: async () =>
      requireJson<SiteStats>(
        await api.workspaces[":slug"].sites[":siteId"].stats.$get({
          param: { slug, siteId },
          query: {
            ...rangeQuery(range, filters),
            grain: range.grain,
            ...(breakdown ? { breakdown } : {}),
          },
        }),
        "views"
      ),
    staleTime: statsStaleMs,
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
    staleTime: statsStaleMs,
  })
}

export async function createConversionDefinition(
  slug: string,
  siteId: string,
  body:
    | { kind?: "event"; eventName: string; label: string }
    | { kind: "page"; pathPattern: string; label: string }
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

export type SiteFunnelStep = {
  position: number
  conversionId: string
  label: string
  kind: "event" | "page"
}

export type SiteFunnel = {
  id: string
  name: string
  createdAt: number
  steps: SiteFunnelStep[]
}

export type FunnelReport = {
  funnel: { id: string; name: string }
  truncated: boolean
  steps: Array<{
    position: number
    label: string
    visitors: number
    dropoff: number
    rate: number | null
  }>
}

export function siteFunnelsQueryOptions(slug: string, siteId: string) {
  return queryOptions({
    queryKey: ["site-funnels", slug, siteId] as const,
    queryFn: async () =>
      requireJson<{ funnels: SiteFunnel[] }>(
        await api.workspaces[":slug"].sites[":siteId"].funnels.$get({
          param: { slug, siteId },
        }),
        "funnels"
      ),
    staleTime: statsStaleMs,
  })
}

export function funnelStatsQueryOptions(
  slug: string,
  siteId: string,
  funnelId: string,
  range: StatsRange,
  filters: StatsFilters = {}
) {
  return queryOptions({
    queryKey: [
      "funnel-stats",
      slug,
      siteId,
      funnelId,
      range,
      filters,
    ] as const,
    queryFn: async () => {
      const response = await api.workspaces[":slug"].sites[":siteId"].funnels[
        ":funnelId"
      ].stats.$get({
        param: { slug, siteId, funnelId },
        query: rangeQuery(range, filters),
      })
      if (response.status === 404) {
        throw new Error("Funnel not found.")
      }
      return requireJson<FunnelReport>(response, "steps")
    },
    staleTime: statsStaleMs,
  })
}

export async function createFunnel(
  slug: string,
  siteId: string,
  body: { name: string; steps: string[] }
) {
  const response = await api.workspaces[":slug"].sites[":siteId"].funnels.$post(
    {
      param: { slug, siteId },
      json: body,
    }
  )
  if (response.status === 403) {
    throw new Error("You cannot manage funnels.")
  }
  if (response.status === 409) {
    throw new Error("A funnel with that name already exists.")
  }
  if (response.status === 400) {
    const payload = (await response.json().catch(() => null)) as {
      message?: string
    } | null
    throw new Error(payload?.message ?? "Choose two different goals.")
  }
  if (!response.ok) {
    throw new Error("Could not add the funnel.")
  }
  return requireJson<{ funnel: SiteFunnel }>(response, "funnel")
}

export async function deleteFunnel(
  slug: string,
  siteId: string,
  funnelId: string
) {
  const response = await api.workspaces[":slug"].sites[":siteId"].funnels[
    ":funnelId"
  ].$delete({
    param: { slug, siteId, funnelId },
  })
  if (response.status === 403) {
    throw new Error("You cannot manage funnels.")
  }
  if (response.status === 404) {
    throw new Error("Funnel not found.")
  }
  if (!response.ok) {
    throw new Error("Could not remove the funnel.")
  }
}

export type PropertyKey = {
  key: string
  visitors: number
}

export function sitePropertiesQueryOptions(slug: string, siteId: string) {
  return queryOptions({
    queryKey: ["site-properties", slug, siteId] as const,
    queryFn: async () =>
      requireJson<{ keys: PropertyKey[] }>(
        await api.workspaces[":slug"].sites[":siteId"].properties.$get({
          param: { slug, siteId },
        }),
        "keys"
      ),
    staleTime: statsStaleMs,
  })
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

export async function purgeSiteData(slug: string, siteId: string) {
  const response = await api.workspaces[":slug"].sites[":siteId"].purge.$post({
    param: { slug, siteId },
  })
  if (response.status === 404) {
    throw new Error("Purge is only available in development.")
  }
  if (response.status === 409) {
    throw new Error("This site is revoked.")
  }
  if (!response.ok) {
    throw new Error("Could not purge dummy data.")
  }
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

export function statsQueryFromSearch(search: StatsSearch): StatsQuery {
  const range = rangeFromSearch(search)
  return {
    range: { ...range, tz: search.tz },
    filters: filtersFromSearch(search),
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

export type PreloadStatsSearch = StatsSearch &
  Pick<SiteSearch, "compare" | "compareFrom" | "compareTo">

export function prefetchSiteStats(
  queryClient: QueryClient,
  slug: string,
  siteId: string,
  search: PreloadStatsSearch,
  options?: { includeBreakdowns?: boolean }
) {
  const { range, filters } = statsQueryFromSearch(search)
  const comparison = comparisonRangeFromSearch(search as SiteSearch, range)
  const previous = {
    ...(comparison ?? previousStatsRange(range)),
    tz: range.tz,
  }
  const swallow = () => undefined

  void queryClient
    .query(siteStatsQueryOptions(slug, siteId, undefined, range, filters))
    .catch(swallow)

  void queryClient
    .query(siteStatsQueryOptions(slug, siteId, undefined, previous, filters))
    .catch(swallow)

  if (!options?.includeBreakdowns) return

  for (const breakdown of defaultPanelBreakdowns) {
    void queryClient
      .query(siteStatsQueryOptions(slug, siteId, breakdown, range, filters))
      .catch(swallow)
  }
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

export const activityTypes = ["all", "pageviews", "signups"] as const

export type ActivityType = (typeof activityTypes)[number]

export type ActivityItem =
  | {
      kind: "pageview" | "event"
      id: string
      sessionId: string
      recordingId: string | null
      at: number
      name: string
      path: string
      source: string
      referrer: string
      country: string
      city: string
      browser: string
      device: string
      actorType: string
      actorProvider: string
      actorVerified: boolean
    }
  | {
      kind: "signup"
      id: string
      sessionId: string
      recordingId: string | null
      at: number
      firstSource: string
      lastSource: string
      landing: string
      country: string
      firstSeenAt: number
      actorType: string
      actorProvider: string
      actorVerified: boolean
    }

type ActivityPage = { items: ActivityItem[]; nextBefore: number | null }

export function activityQueryOptions(
  slug: string,
  siteId: string,
  type: ActivityType,
  range: StatsRange,
  filters: StatsFilters
) {
  return infiniteQueryOptions({
    queryKey: ["activity", slug, siteId, type, range, filters] as const,
    queryFn: async ({ pageParam }) =>
      (
        await requireJson<{ activity: ActivityPage }>(
          await api.workspaces[":slug"].sites[":siteId"].activity.$get({
            param: { slug, siteId },
            query: {
              ...rangeQuery(range, filters),
              type,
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

export type SessionDetail = {
  session: {
    id: string
    visitorId: string
    startedAt: number
    endedAt: number
    durationMs: number
    entryPath: string
    exitPath: string
    actorType: string
    actorProvider: string
    actorVerified: boolean
    country: string
    city: string
    browser: string
    device: string
    os: string
    source: string
    recordingId: string | null
  }
  visitor: {
    userId: string | null
    email: string | null
    firstPath: string | null
    firstSource: string
    firstSeenAt: number
  } | null
  events: Array<{
    id: string
    at: number
    name: string
    path: string
    source: string
  }>
}

export function sessionDetailQueryOptions(
  slug: string,
  siteId: string,
  sessionId: string
) {
  return queryOptions({
    queryKey: ["session-detail", slug, siteId, sessionId] as const,
    queryFn: async () =>
      requireJson<SessionDetail>(
        await api.workspaces[":slug"].sites[":siteId"].sessions[
          ":sessionId"
        ].$get({
          param: { slug, siteId, sessionId },
        }),
        "session"
      ),
    enabled: Boolean(sessionId),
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
    path?: string
    actorType?: "human" | "agent" | "crawler" | "bot" | "unknown"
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
            ...(filters?.path ? { path: filters.path } : {}),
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

export function recordingEventsQueryOptions(
  slug: string,
  siteId: string,
  recordingId: string,
  completed = false
) {
  return queryOptions({
    queryKey: ["recording-events", slug, siteId, recordingId] as const,
    queryFn: () => fetchRecordingEvents(slug, siteId, recordingId),
    staleTime: completed ? Infinity : statsStaleMs,
  })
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

export type AiReport = {
  conversionLabel: string
  summary: {
    searchIndexCrawls: number
    liveCitations: number
    trainingCrawls: number
    totalCrawls: number
    verifiedCrawls: number
    crawlErrors: number
    aiReferrals: number
    aiConversions: number
    aiConversionRate: number | null
    searchReferrals: number
    searchConversions: number
    searchConversionRate: number | null
  }
  providers: Array<{
    provider: string
    source: string
    label: string
    indexCrawls: number
    liveCitations: number
    trainingCrawls: number
    errors: number
    verified: number
    referrals: number
    conversions: number
    conversionRate: number | null
  }>
  pages: Array<{
    path: string
    indexCrawls: number
    liveCitations: number
    trainingCrawls: number
    errors: number
    referrals: number
    conversions: number
    humanVisitors: number
    isDiscoveryFile: boolean
  }>
  errors: Array<{
    path: string
    provider: string
    status: string
    count: number
    lastSeenAt: number
  }>
  recentSessions: Array<{
    sessionId: string
    source: string
    landingPath: string
    startedAt: number
    durationMs: number
    pageviewCount: number
    converted: boolean
    recordingId: string | null
  }>
}

export type AiReadinessAudit = {
  domain: string
  checkedAt: number
  skippedReason?: string
  robotsTxt: {
    found: boolean
    status: number | null
  }
  llmsTxt: {
    found: boolean
    status: number | null
    bytes: number
  }
  bots: Array<{
    bot: string
    provider: string
    purpose: "search_index" | "user_retrieval" | "training_crawl"
    status: "allowed" | "blocked" | "unspecified"
  }>
}

export function siteAiQueryOptions(
  slug: string,
  siteId: string,
  range: StatsRange,
  goal?: string
) {
  return queryOptions({
    queryKey: ["site-ai", slug, siteId, range, goal ?? ""] as const,
    queryFn: async () =>
      requireJson<AiReport>(
        await api.workspaces[":slug"].sites[":siteId"].ai.$get({
          param: { slug, siteId },
          query: {
            start: range.start,
            end: range.end,
            grain: range.grain,
            ...(range.tz ? { tz: range.tz } : {}),
            ...(goal ? { goal } : {}),
          },
        }),
        "summary"
      ),
    staleTime: statsStaleMs,
  })
}

export function siteAiAuditQueryOptions(slug: string, siteId: string) {
  return queryOptions({
    queryKey: ["site-ai-audit", slug, siteId] as const,
    queryFn: async () =>
      requireJson<AiReadinessAudit>(
        await api.workspaces[":slug"].sites[":siteId"].ai.audit.$get({
          param: { slug, siteId },
        }),
        "bots"
      ),
    staleTime: 5 * 60_000,
  })
}
