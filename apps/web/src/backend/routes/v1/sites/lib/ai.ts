import { and, desc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm"

import {
  analyticsSession,
  event,
  eventProp,
  sessionRecording,
} from "../../../../db/schema"
import { liveEventCondition, liveSessionCondition } from "../../../../lib/actor"
import type { Database } from "../../../../lib/db"

import {
  conversionMatchCondition,
  getConversionDefinition,
  listConversionDefinitions,
} from "./conversions"
import { asNumber, sourceSql, type StatsRange } from "./stats"

const aiSources = [
  "chatgpt",
  "claude",
  "perplexity",
  "gemini",
  "copilot",
  "meta ai",
  "mistral",
  "grok",
] as const

const searchSources = ["google", "bing", "duckduckgo"] as const

type AiProviderMeta = {
  provider: string
  source: (typeof aiSources)[number]
  label: string
}

const aiProviders: AiProviderMeta[] = [
  { provider: "openai", source: "chatgpt", label: "OpenAI / ChatGPT" },
  { provider: "anthropic", source: "claude", label: "Anthropic / Claude" },
  { provider: "perplexity", source: "perplexity", label: "Perplexity" },
  { provider: "google", source: "gemini", label: "Google / Gemini" },
  { provider: "microsoft", source: "copilot", label: "Microsoft / Copilot" },
  { provider: "meta", source: "meta ai", label: "Meta AI" },
  { provider: "mistral", source: "mistral", label: "Mistral" },
  { provider: "xai", source: "grok", label: "xAI / Grok" },
]

const discoveryPathPattern =
  /^\/(?:robots\.txt|llms(?:-full)?\.txt|sitemap(?:[-_][^/]+)?\.xml)(?:$|\?)/i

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

function rate(conversions: number, visitors: number): number | null {
  if (visitors <= 0) return null
  return Math.min(1, conversions / visitors)
}

function isErrorStatusSql(column: ReturnType<typeof sql>) {
  return sql`cast(${column} as integer) >= 400`
}

export async function loadAiReport(
  db: Database,
  input: {
    siteId: string
    range: StatsRange
    goalId?: string
  }
): Promise<AiReport> {
  const { siteId, range, goalId } = input
  const baseWhere = and(
    eq(event.siteId, siteId),
    gte(event.timestamp, range.start),
    lt(event.timestamp, range.end),
    liveEventCondition()
  )

  let conversionLabel = "Signups"
  let conversionMatch = eq(event.name, "signup")
  if (goalId) {
    const def = await getConversionDefinition(db, siteId, goalId)
    if (def) {
      conversionLabel = def.label
      const matched = conversionMatchCondition([def])
      if (matched) conversionMatch = matched
    }
  } else {
    const defs = await listConversionDefinitions(db, siteId)
    if (defs.length > 0) {
      const matched = conversionMatchCondition(defs)
      if (matched) {
        conversionMatch = matched
        conversionLabel = defs.length === 1 ? defs[0]!.label : "Conversions"
      }
    }
  }

  const convertedVisitors = db
    .selectDistinct({ visitorId: event.visitorId })
    .from(event)
    .where(and(baseWhere, eq(event.actorType, "human"), conversionMatch))
    .as("ai_converted_visitors")

  const sysProps = db
    .select({
      eventId: eventProp.eventId,
      purpose: sql<string>`coalesce(max(case when ${eventProp.key} = '$actor_purpose' then ${eventProp.value} end), '')`.as(
        "purpose"
      ),
      httpStatus: sql<string>`coalesce(max(case when ${eventProp.key} = '$http_status' then ${eventProp.value} end), '')`.as(
        "http_status"
      ),
    })
    .from(eventProp)
    .where(
      and(
        eq(eventProp.siteId, siteId),
        gte(eventProp.timestamp, range.start),
        lt(eventProp.timestamp, range.end),
        inArray(eventProp.key, ["$actor_purpose", "$http_status"])
      )
    )
    .groupBy(eventProp.eventId)
    .as("ai_sys_props")

  const source = sourceSql()
  const isError = isErrorStatusSql(sql`${sysProps.httpStatus}`)
  const isAutomated = sql`${event.actorType} in ('agent', 'crawler')`
  const isAiReferral = sql`${event.actorType} = 'human' and ${source} in ('chatgpt', 'claude', 'perplexity', 'gemini', 'copilot', 'meta ai', 'mistral', 'grok')`
  const isSearchReferral = sql`${event.actorType} = 'human' and ${source} in ('google', 'bing', 'duckduckgo')`

  const [
    crawlProviderRows,
    humanSourceRows,
    pageCrawlRows,
    pageHumanRows,
    errorRows,
    recentAiEvents,
  ] = await Promise.all([
    db
      .select({
        provider: event.actorProvider,
        indexCrawls: sql<number>`coalesce(sum(case when ${sysProps.purpose} = 'search_index' then 1 else 0 end), 0)`,
        liveCitations: sql<number>`coalesce(sum(case when ${sysProps.purpose} = 'user_retrieval' then 1 else 0 end), 0)`,
        trainingCrawls: sql<number>`coalesce(sum(case when ${sysProps.purpose} = 'training_crawl' then 1 else 0 end), 0)`,
        totalCrawls: sql<number>`count(*)`,
        verified: sql<number>`coalesce(sum(case when ${event.actorVerified} = 1 then 1 else 0 end), 0)`,
        errors: sql<number>`coalesce(sum(case when ${isError} then 1 else 0 end), 0)`,
      })
      .from(event)
      .leftJoin(sysProps, eq(sysProps.eventId, event.id))
      .where(and(baseWhere, eq(event.name, "pageview"), isAutomated))
      .groupBy(event.actorProvider),

    db
      .select({
        source,
        visitors: sql<number>`count(distinct ${event.visitorId})`,
        conversions: sql<number>`count(distinct case when ${convertedVisitors.visitorId} is not null then ${event.visitorId} end)`,
      })
      .from(event)
      .leftJoin(
        convertedVisitors,
        eq(convertedVisitors.visitorId, event.visitorId)
      )
      .where(
        and(
          baseWhere,
          eq(event.name, "pageview"),
          sql`(${isAiReferral} or ${isSearchReferral})`
        )
      )
      .groupBy(source),

    db
      .select({
        path: event.path,
        indexCrawls: sql<number>`coalesce(sum(case when ${sysProps.purpose} = 'search_index' then 1 else 0 end), 0)`,
        liveCitations: sql<number>`coalesce(sum(case when ${sysProps.purpose} = 'user_retrieval' then 1 else 0 end), 0)`,
        trainingCrawls: sql<number>`coalesce(sum(case when ${sysProps.purpose} = 'training_crawl' then 1 else 0 end), 0)`,
        errors: sql<number>`coalesce(sum(case when ${isError} then 1 else 0 end), 0)`,
      })
      .from(event)
      .leftJoin(sysProps, eq(sysProps.eventId, event.id))
      .where(and(baseWhere, eq(event.name, "pageview"), isAutomated))
      .groupBy(event.path)
      .limit(200),

    db
      .select({
        path: event.path,
        referrals: sql<number>`count(distinct case when ${isAiReferral} then ${event.visitorId} end)`,
        conversions: sql<number>`count(distinct case when ${isAiReferral} and ${convertedVisitors.visitorId} is not null then ${event.visitorId} end)`,
        humanVisitors: sql<number>`count(distinct ${event.visitorId})`,
      })
      .from(event)
      .leftJoin(
        convertedVisitors,
        eq(convertedVisitors.visitorId, event.visitorId)
      )
      .where(
        and(baseWhere, eq(event.name, "pageview"), eq(event.actorType, "human"))
      )
      .groupBy(event.path)
      .limit(250),

    db
      .select({
        path: event.path,
        provider: event.actorProvider,
        status: sysProps.httpStatus,
        count: sql<number>`count(*)`,
        lastSeenAt: sql<number>`max(${event.timestamp})`,
      })
      .from(event)
      .innerJoin(sysProps, eq(sysProps.eventId, event.id))
      .where(
        and(baseWhere, eq(event.name, "pageview"), isAutomated, isError)
      )
      .groupBy(event.path, event.actorProvider, sql`${sysProps.httpStatus}`)
      .orderBy(desc(sql`count(*)`))
      .limit(50),

    db
      .select({
        sessionId: event.sessionId,
        visitorId: event.visitorId,
        source,
        landingPath: sql<string>`min(${event.path})`,
        startedAt: sql<number>`min(${event.timestamp})`,
        converted: sql<number>`max(case when ${convertedVisitors.visitorId} is not null then 1 else 0 end)`,
      })
      .from(event)
      .leftJoin(
        convertedVisitors,
        eq(convertedVisitors.visitorId, event.visitorId)
      )
      .where(
        and(
          baseWhere,
          eq(event.name, "pageview"),
          isAiReferral,
          ne(event.sessionId, "")
        )
      )
      .groupBy(event.sessionId, event.visitorId, source)
      .orderBy(desc(sql`min(${event.timestamp})`))
      .limit(15),
  ])

  const crawlByProvider = new Map(
    crawlProviderRows.map((row) => [row.provider, row])
  )
  const humanBySource = new Map(
    humanSourceRows.map((row) => [row.source, row])
  )

  let searchIndexCrawls = 0
  let liveCitations = 0
  let trainingCrawls = 0
  let totalCrawls = 0
  let verifiedCrawls = 0
  let crawlErrors = 0

  for (const row of crawlProviderRows) {
    searchIndexCrawls += asNumber(row.indexCrawls)
    liveCitations += asNumber(row.liveCitations)
    trainingCrawls += asNumber(row.trainingCrawls)
    totalCrawls += asNumber(row.totalCrawls)
    verifiedCrawls += asNumber(row.verified)
    crawlErrors += asNumber(row.errors)
  }

  let aiReferrals = 0
  let aiConversions = 0
  for (const src of aiSources) {
    const row = humanBySource.get(src)
    if (!row) continue
    aiReferrals += asNumber(row.visitors)
    aiConversions += asNumber(row.conversions)
  }

  let searchReferrals = 0
  let searchConversions = 0
  for (const src of searchSources) {
    const row = humanBySource.get(src)
    if (!row) continue
    searchReferrals += asNumber(row.visitors)
    searchConversions += asNumber(row.conversions)
  }

  const providers = aiProviders
    .map((meta) => {
      const crawl = crawlByProvider.get(meta.provider)
      const human = humanBySource.get(meta.source)
      const referrals = asNumber(human?.visitors)
      const conversions = asNumber(human?.conversions)
      return {
        provider: meta.provider,
        source: meta.source,
        label: meta.label,
        indexCrawls: asNumber(crawl?.indexCrawls),
        liveCitations: asNumber(crawl?.liveCitations),
        trainingCrawls: asNumber(crawl?.trainingCrawls),
        errors: asNumber(crawl?.errors),
        verified: asNumber(crawl?.verified),
        referrals,
        conversions,
        conversionRate: rate(conversions, referrals),
      }
    })
    .sort(
      (a, b) =>
        b.liveCitations * 5 +
        b.referrals * 8 +
        b.indexCrawls +
        b.trainingCrawls -
        (a.liveCitations * 5 +
          a.referrals * 8 +
          a.indexCrawls +
          a.trainingCrawls)
    )

  const pageMap = new Map<
    string,
    {
      path: string
      indexCrawls: number
      liveCitations: number
      trainingCrawls: number
      errors: number
      referrals: number
      conversions: number
      humanVisitors: number
      isDiscoveryFile: boolean
    }
  >()

  for (const row of pageCrawlRows) {
    pageMap.set(row.path, {
      path: row.path,
      indexCrawls: asNumber(row.indexCrawls),
      liveCitations: asNumber(row.liveCitations),
      trainingCrawls: asNumber(row.trainingCrawls),
      errors: asNumber(row.errors),
      referrals: 0,
      conversions: 0,
      humanVisitors: 0,
      isDiscoveryFile: discoveryPathPattern.test(row.path),
    })
  }

  for (const row of pageHumanRows) {
    const referrals = asNumber(row.referrals)
    const existing = pageMap.get(row.path)
    if (existing) {
      existing.referrals = referrals
      existing.conversions = asNumber(row.conversions)
      existing.humanVisitors = asNumber(row.humanVisitors)
    } else if (referrals > 0) {
      pageMap.set(row.path, {
        path: row.path,
        indexCrawls: 0,
        liveCitations: 0,
        trainingCrawls: 0,
        errors: 0,
        referrals,
        conversions: asNumber(row.conversions),
        humanVisitors: asNumber(row.humanVisitors),
        isDiscoveryFile: discoveryPathPattern.test(row.path),
      })
    }
  }

  const pages = Array.from(pageMap.values())
    .sort(
      (a, b) =>
        b.referrals * 8 +
        b.liveCitations * 4 +
        b.indexCrawls +
        b.trainingCrawls +
        b.errors * 3 -
        (a.referrals * 8 +
          a.liveCitations * 4 +
          a.indexCrawls +
          a.trainingCrawls +
          a.errors * 3)
    )
    .slice(0, 100)

  const sessionIds = recentAiEvents.map((row) => row.sessionId)
  const [sessionMetaRows, recordingRows] =
    sessionIds.length > 0
      ? await Promise.all([
          db
            .select({
              id: analyticsSession.id,
              startedAt: analyticsSession.startedAt,
              endedAt: analyticsSession.endedAt,
              pageviewCount: analyticsSession.pageviewCount,
              entryPath: analyticsSession.entryPath,
            })
            .from(analyticsSession)
            .where(
              and(
                eq(analyticsSession.siteId, siteId),
                liveSessionCondition(),
                inArray(analyticsSession.id, sessionIds)
              )
            ),
          db
            .select({
              id: sessionRecording.id,
              sessionId: sessionRecording.sessionId,
            })
            .from(sessionRecording)
            .where(
              and(
                eq(sessionRecording.siteId, siteId),
                inArray(sessionRecording.sessionId, sessionIds)
              )
            )
            .orderBy(desc(sessionRecording.startedAt)),
        ])
      : [[], []]

  const sessionMetaMap = new Map(sessionMetaRows.map((row) => [row.id, row]))
  const recordingBySession = new Map<string, string>()
  for (const rec of recordingRows) {
    if (!recordingBySession.has(rec.sessionId)) {
      recordingBySession.set(rec.sessionId, rec.id)
    }
  }

  const recentSessions = recentAiEvents.map((row) => {
    const meta = sessionMetaMap.get(row.sessionId)
    const startedAt = meta ? meta.startedAt : asNumber(row.startedAt)
    const durationMs = meta ? Math.max(0, meta.endedAt - meta.startedAt) : 0
    return {
      sessionId: row.sessionId,
      source: row.source,
      landingPath: meta?.entryPath || row.landingPath || "/",
      startedAt,
      durationMs,
      pageviewCount: meta?.pageviewCount ?? 1,
      converted: asNumber(row.converted) > 0,
      recordingId: recordingBySession.get(row.sessionId) ?? null,
    }
  })

  return {
    conversionLabel,
    summary: {
      searchIndexCrawls,
      liveCitations,
      trainingCrawls,
      totalCrawls,
      verifiedCrawls,
      crawlErrors,
      aiReferrals,
      aiConversions,
      aiConversionRate: rate(aiConversions, aiReferrals),
      searchReferrals,
      searchConversions,
      searchConversionRate: rate(searchConversions, searchReferrals),
    },
    providers,
    pages,
    errors: errorRows.map((row) => ({
      path: row.path,
      provider: row.provider,
      status: row.status,
      count: asNumber(row.count),
      lastSeenAt: asNumber(row.lastSeenAt),
    })),
    recentSessions,
  }
}

export type BotAccessStatus = "allowed" | "blocked" | "unspecified"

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
    status: BotAccessStatus
  }>
}

const auditedBots: Array<{
  bot: string
  provider: string
  purpose: "search_index" | "user_retrieval" | "training_crawl"
}> = [
  { bot: "OAI-SearchBot", provider: "openai", purpose: "search_index" },
  { bot: "ChatGPT-User", provider: "openai", purpose: "user_retrieval" },
  { bot: "GPTBot", provider: "openai", purpose: "training_crawl" },
  { bot: "Claude-SearchBot", provider: "anthropic", purpose: "search_index" },
  { bot: "Claude-User", provider: "anthropic", purpose: "user_retrieval" },
  { bot: "ClaudeBot", provider: "anthropic", purpose: "training_crawl" },
  { bot: "PerplexityBot", provider: "perplexity", purpose: "search_index" },
  { bot: "Perplexity-User", provider: "perplexity", purpose: "user_retrieval" },
  { bot: "Google-Extended", provider: "google", purpose: "training_crawl" },
]

function isPublicHostname(domain: string): boolean {
  const lower = domain.trim().toLowerCase()
  if (!lower || !lower.includes(".")) return false
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return false
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(lower) || lower.includes(":")) {
    return false
  }
  return true
}

function parseRobotsRules(content: string) {
  const groups: Array<{
    agents: string[]
    rules: Array<{ allow: boolean; path: string }>
  }> = []
  let current: {
    agents: string[]
    rules: Array<{ allow: boolean; path: string }>
  } | null = null
  let sawRule = false

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim()
    if (!line) continue
    const sep = line.indexOf(":")
    if (sep <= 0) continue
    const field = line.slice(0, sep).trim().toLowerCase()
    const value = line.slice(sep + 1).trim()
    if (field === "user-agent") {
      if (!current || sawRule) {
        current = { agents: [], rules: [] }
        groups.push(current)
        sawRule = false
      }
      if (value) current.agents.push(value.toLowerCase())
    } else if (field === "allow" || field === "disallow") {
      if (!current) continue
      sawRule = true
      current.rules.push({ allow: field === "allow", path: value })
    }
  }
  return groups
}

function evaluateBotForRoot(
  groups: ReturnType<typeof parseRobotsRules>,
  botName: string
): BotAccessStatus {
  const lower = botName.toLowerCase()
  const specific = groups.filter((group) => group.agents.includes(lower))
  const matched =
    specific.length > 0
      ? specific
      : groups.filter((group) => group.agents.includes("*"))
  if (matched.length === 0) return "unspecified"

  let best: { allow: boolean; length: number } | null = null
  for (const group of matched) {
    for (const rule of group.rules) {
      if (!rule.path) continue
      if (rule.path !== "/" && rule.path !== "/*") continue
      const len = rule.path.length
      if (!best || len > best.length || (len === best.length && rule.allow)) {
        best = { allow: rule.allow, length: len }
      }
    }
  }
  if (!best) return "allowed"
  return best.allow ? "allowed" : "blocked"
}

async function fetchTextSafe(url: string) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": "ZaniReadinessCheck/1.0 (+https://zani.analytics)",
      },
    })
    const raw = response.ok ? (await response.text()).slice(0, 64_000) : ""
    return { ok: response.ok, status: response.status, text: raw }
  } catch {
    return { ok: false, status: null, text: "" }
  } finally {
    clearTimeout(timeout)
  }
}

export async function auditSiteAiReadiness(
  domain: string
): Promise<AiReadinessAudit> {
  const checkedAt = Date.now()
  if (!isPublicHostname(domain)) {
    return {
      domain,
      checkedAt,
      skippedReason: "Only public domains can be audited.",
      robotsTxt: { found: false, status: null },
      llmsTxt: { found: false, status: null, bytes: 0 },
      bots: auditedBots.map((item) => ({ ...item, status: "unspecified" })),
    }
  }

  const [robots, llms] = await Promise.all([
    fetchTextSafe(`https://${domain}/robots.txt`),
    fetchTextSafe(`https://${domain}/llms.txt`),
  ])
  const groups = robots.ok ? parseRobotsRules(robots.text) : []

  return {
    domain,
    checkedAt,
    robotsTxt: { found: robots.ok, status: robots.status },
    llmsTxt: {
      found: llms.ok,
      status: llms.status,
      bytes: llms.ok ? llms.text.length : 0,
    },
    bots: auditedBots.map((item) => ({
      ...item,
      status: robots.ok
        ? evaluateBotForRoot(groups, item.bot)
        : "unspecified",
    })),
  }
}
