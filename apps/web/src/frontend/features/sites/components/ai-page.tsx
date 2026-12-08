import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  AlertTriangleIcon,
  BadgeCheckIcon,
  CheckCircle2Icon,
  DownloadIcon,
  PlayIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
} from "lucide-react"
import { useMemo, useState } from "react"

import { Segmented } from "@components/segmented"
import { Button } from "@components/ui/button"
import { formatRelative } from "@lib/utils"

import {
  siteAiAuditQueryOptions,
  siteAiQueryOptions,
  type AiReadinessAudit,
  type AiReport,
} from "../api"
import { downloadCsv } from "../lib/csv"
import { dimensionLabel } from "../lib/dimension-labels"
import { formatDurationMs } from "../lib/search"
import { useSiteSearch } from "../lib/use-site-search"
import { DimensionIcon } from "./dimension-icon"

const pageModes = ["all", "cited_no_clicks", "errors", "discovery"] as const
type PageMode = (typeof pageModes)[number]
const pageModeLabels: Record<PageMode, string> = {
  all: "All",
  cited_no_clicks: "Cited, no clicks",
  errors: "Errors",
  discovery: "Discovery",
}

function formatRate(value: number | null) {
  if (value == null) return "—"
  return `${Math.round(value * 1000) / 10}%`
}

function statusClass(status: string) {
  if (status === "403" || status === "429" || status.startsWith("5")) {
    return "text-destructive"
  }
  if (status === "404") return "text-amber-600 dark:text-amber-400"
  return "text-muted-foreground"
}

function FunnelHero({ report }: { report: AiReport }) {
  const { summary, conversionLabel } = report
  const aiVsSearch =
    summary.aiConversionRate != null && summary.searchConversionRate != null
      ? summary.aiConversionRate - summary.searchConversionRate
      : null

  const stages = [
    {
      step: "1. Indexed",
      value: summary.searchIndexCrawls.toLocaleString(),
      detail:
        summary.trainingCrawls > 0
          ? `+ ${summary.trainingCrawls.toLocaleString()} training crawls`
          : "Search index crawls",
    },
    {
      step: "2. Live cited",
      value: summary.liveCitations.toLocaleString(),
      detail:
        summary.verifiedCrawls > 0 && summary.totalCrawls > 0
          ? `${Math.round((summary.verifiedCrawls / summary.totalCrawls) * 100)}% verified bots`
          : "Real-time user fetches",
    },
    {
      step: "3. Clicked",
      value: summary.aiReferrals.toLocaleString(),
      detail:
        summary.searchReferrals > 0
          ? `vs ${summary.searchReferrals.toLocaleString()} from search`
          : "Human AI referrals",
    },
    {
      step: `4. ${conversionLabel}`,
      value: summary.aiConversions.toLocaleString(),
      detail:
        summary.aiConversionRate != null
          ? `${formatRate(summary.aiConversionRate)} conv.${
              summary.searchConversionRate != null
                ? ` · Search ${formatRate(summary.searchConversionRate)}`
                : ""
            }`
          : "No conversions yet",
      tone:
        aiVsSearch == null
          ? ""
          : aiVsSearch > 0
            ? "text-emerald-700 dark:text-emerald-400"
            : "",
    },
    {
      step: "Crawl errors",
      value: summary.crawlErrors.toLocaleString(),
      detail:
        summary.crawlErrors > 0
          ? "403 / 404 / 429 / 5xx"
          : "No blocked AI fetches",
      tone:
        summary.crawlErrors > 0
          ? "text-destructive"
          : "text-emerald-700 dark:text-emerald-400",
    },
  ]

  return (
    <section className="rounded-2xl border border-border bg-card shadow-card p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-normal tracking-tight">
            AI attribution funnel
          </h2>
          <p className="text-xs text-muted-foreground">
            Ground-truth crawls, live citations, human referrals, and{" "}
            {conversionLabel.toLowerCase()}.
          </p>
        </div>
        {aiVsSearch != null && summary.aiReferrals >= 5 ? (
          <span
            className={`rounded-md bg-muted px-2 py-0.5 font-mono text-xs tabular-nums ${
              aiVsSearch >= 0
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-muted-foreground"
            }`}
          >
            AI converts {aiVsSearch >= 0 ? "+" : ""}
            {Math.round(aiVsSearch * 1000) / 10}pp vs Search
          </span>
        ) : null}
      </div>

      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {stages.map((stage) => (
          <li
            key={stage.step}
            className="rounded-lg bg-muted/40 px-3 py-2.5"
          >
            <div className="text-[11px] text-muted-foreground">
              {stage.step}
            </div>
            <div
              className={`mt-1 font-mono text-2xl font-medium tracking-tight tabular-nums ${stage.tone ?? ""}`}
            >
              {stage.value}
            </div>
            <div className="mt-1 truncate text-[11px] text-muted-foreground">
              {stage.detail}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function ProvidersCard({
  slug,
  siteId,
  providers,
  conversionLabel,
}: {
  slug: string
  siteId: string
  providers: AiReport["providers"]
  conversionLabel: string
}) {
  const active = providers.filter(
    (row) =>
      row.indexCrawls > 0 ||
      row.liveCitations > 0 ||
      row.trainingCrawls > 0 ||
      row.referrals > 0 ||
      row.errors > 0
  )

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">AI platforms</h2>
        <span className="text-xs text-muted-foreground">
          Crawls → Referrals → {conversionLabel}
        </span>
      </div>
      {active.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          No AI crawls or referrals in this range. Add the server snippet in{" "}
          <Link
            to="/$slug/$siteId/settings"
            params={{ slug, siteId }}
            hash="install"
            className="ml-1 underline underline-offset-2 hover:text-foreground"
          >
            Settings
          </Link>
          .
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div className="mt-3 mb-1 flex h-6 min-w-[26rem] items-center gap-2 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
            <span className="flex-1">Platform</span>
            <span className="w-14 text-right">Index</span>
            <span className="w-14 text-right">Cited</span>
            <span className="w-14 text-right">Clicks</span>
            <span className="w-16 text-right">Conv.</span>
          </div>
          <ul className="min-w-[26rem] space-y-0.5">
            {active.map((row) => (
              <li key={row.provider}>
                <Link
                  to="/$slug/$siteId"
                  params={{ slug, siteId }}
                  search={(prev) => ({
                    ...prev,
                    source: row.referrals > 0 ? row.source : undefined,
                    actor: row.referrals > 0 ? "human" : "all",
                    actor_provider:
                      row.referrals > 0 ? undefined : row.provider,
                  })}
                  className="flex h-[32px] items-center gap-2 rounded-md px-2 text-[13px] transition-colors hover:bg-muted/60"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <DimensionIcon dimension="source" value={row.source} />
                    <span className="truncate font-medium">{row.label}</span>
                    {row.verified > 0 ? (
                      <BadgeCheckIcon
                        aria-label="Verified bot"
                        className="size-3.5 shrink-0 text-emerald-600"
                      />
                    ) : null}
                    {row.errors > 0 ? (
                      <span className="rounded bg-destructive/10 px-1 py-0.5 font-mono text-[10px] text-destructive">
                        {row.errors} err
                      </span>
                    ) : null}
                  </span>
                  <span className="w-14 text-right font-mono text-muted-foreground tabular-nums">
                    {row.indexCrawls.toLocaleString()}
                  </span>
                  <span className="w-14 text-right font-mono tabular-nums">
                    {row.liveCitations.toLocaleString()}
                  </span>
                  <span className="w-14 text-right font-mono tabular-nums">
                    {row.referrals.toLocaleString()}
                  </span>
                  <span className="w-16 text-right font-mono text-muted-foreground tabular-nums">
                    {row.conversions > 0
                      ? `${row.conversions} (${formatRate(row.conversionRate)})`
                      : "—"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function CrawlErrorsCard({
  slug,
  siteId,
  errors,
  now,
}: {
  slug: string
  siteId: string
  errors: AiReport["errors"]
  now: number
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">
          Blocked &amp; broken for AI
        </h2>
        <span className="text-xs text-muted-foreground">
          Non-2xx responses
        </span>
      </div>
      {errors.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          No 4xx/5xx errors seen by AI crawlers in this range.
        </p>
      ) : (
        <div>
          <div className="mt-3 mb-1 flex h-6 items-center gap-2 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
            <span className="w-10">Code</span>
            <span className="flex-1">Page</span>
            <span className="w-20 text-right">Bot</span>
            <span className="w-12 text-right">Hits</span>
          </div>
          <ul className="max-h-[260px] space-y-0.5 overflow-y-auto">
            {errors.slice(0, 12).map((row) => (
              <li key={`${row.status}:${row.provider}:${row.path}`}>
                <Link
                  to="/$slug/$siteId"
                  params={{ slug, siteId }}
                  search={(prev) => ({
                    ...prev,
                    actor: "all",
                    path: row.path,
                    http_status: row.status,
                  })}
                  title={`Last seen ${formatRelative(row.lastSeenAt, now)}`}
                  className="flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] transition-colors hover:bg-muted/60"
                >
                  <span
                    className={`w-10 shrink-0 font-mono text-xs font-medium ${statusClass(row.status)}`}
                  >
                    {row.status}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono">
                    {row.path}
                  </span>
                  <span className="w-20 shrink-0 truncate text-right text-xs text-muted-foreground">
                    {row.provider
                      ? dimensionLabel("actor_provider", row.provider)
                      : "Bot"}
                  </span>
                  <span className="w-12 shrink-0 text-right font-mono text-muted-foreground tabular-nums">
                    {row.count.toLocaleString()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function PagesOpportunityCard({
  slug,
  siteId,
  pages,
}: {
  slug: string
  siteId: string
  pages: AiReport["pages"]
}) {
  const [mode, setMode] = useState<PageMode>("all")

  const filtered = useMemo(() => {
    switch (mode) {
      case "cited_no_clicks":
        return pages.filter(
          (row) => row.liveCitations > 0 && row.referrals === 0
        )
      case "errors":
        return pages.filter((row) => row.errors > 0)
      case "discovery":
        return pages.filter((row) => row.isDiscoveryFile)
      case "all":
        return pages
    }
  }, [mode, pages])

  function exportCsv() {
    downloadCsv(
      `${siteId}-ai-pages-${mode}.csv`,
      [
        "path",
        "index_crawls",
        "live_citations",
        "training_crawls",
        "ai_referrals",
        "ai_conversions",
        "errors",
        "human_visitors",
      ],
      filtered.map((row) => [
        row.path,
        row.indexCrawls,
        row.liveCitations,
        row.trainingCrawls,
        row.referrals,
        row.conversions,
        row.errors,
        row.humanVisitors,
      ])
    )
  }

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-normal tracking-tight">
            Page AI performance
          </h2>
          <p className="text-xs text-muted-foreground">
            Spot pages AI cites without sending clicks, broken URLs, and{" "}
            <span className="font-mono">/llms.txt</span> fetches.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Page filter"
            options={pageModes}
            value={mode}
            labels={pageModeLabels}
            onChange={setMode}
          />
          {filtered.length > 0 ? (
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={exportCsv}
            >
              <DownloadIcon data-icon="inline-start" />
              CSV
            </Button>
          ) : null}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-10 text-center text-xs text-muted-foreground">
          {mode === "cited_no_clicks"
            ? "No pages with live citations and zero clicks in this range."
            : mode === "errors"
              ? "No pages returned errors to AI crawlers."
              : mode === "discovery"
                ? "No fetches recorded for /llms.txt, /robots.txt, or /sitemap.xml yet."
                : "No AI page activity in this range."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div className="mt-3 mb-1 flex h-6 min-w-[34rem] items-center gap-2 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
            <span className="flex-1">Page</span>
            <span className="w-14 text-right">Index</span>
            <span className="w-16 text-right">Live cite</span>
            <span className="w-16 text-right">AI clicks</span>
            <span className="w-14 text-right">Conv.</span>
            <span className="w-14 text-right">Errors</span>
            <span className="w-16 text-right">Humans</span>
          </div>
          <ul className="max-h-[360px] min-w-[34rem] space-y-0.5 overflow-y-auto">
            {filtered.slice(0, 30).map((row) => (
              <li key={row.path}>
                <Link
                  to="/$slug/$siteId"
                  params={{ slug, siteId }}
                  search={(prev) => ({
                    ...prev,
                    path: row.path,
                    actor: "all",
                  })}
                  className="flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] transition-colors hover:bg-muted/60"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="truncate font-mono">{row.path || "/"}</span>
                    {row.liveCitations > 0 && row.referrals === 0 ? (
                      <span className="shrink-0 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-400">
                        0 clicks
                      </span>
                    ) : null}
                  </span>
                  <span className="w-14 text-right font-mono text-muted-foreground tabular-nums">
                    {row.indexCrawls.toLocaleString()}
                  </span>
                  <span className="w-16 text-right font-mono tabular-nums">
                    {row.liveCitations.toLocaleString()}
                  </span>
                  <span className="w-16 text-right font-mono tabular-nums">
                    {row.referrals.toLocaleString()}
                  </span>
                  <span className="w-14 text-right font-mono text-muted-foreground tabular-nums">
                    {row.conversions > 0 ? row.conversions.toLocaleString() : "—"}
                  </span>
                  <span
                    className={`w-14 text-right font-mono tabular-nums ${
                      row.errors > 0
                        ? "text-destructive"
                        : "text-muted-foreground"
                    }`}
                  >
                    {row.errors > 0 ? row.errors.toLocaleString() : "—"}
                  </span>
                  <span className="w-16 text-right font-mono text-muted-foreground tabular-nums">
                    {row.humanVisitors.toLocaleString()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function ReadinessAuditCard({
  slug,
  siteId,
}: {
  slug: string
  siteId: string
}) {
  const [requested, setRequested] = useState(false)
  const audit = useQuery({
    ...siteAiAuditQueryOptions(slug, siteId),
    enabled: requested,
  })

  const data: AiReadinessAudit | undefined = audit.data
  const blockedSearchBots =
    data?.bots.filter(
      (bot) =>
        (bot.purpose === "search_index" || bot.purpose === "user_retrieval") &&
        bot.status === "blocked"
    ) ?? []

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-normal tracking-tight">
            Robots &amp; llms.txt check
          </h2>
          <p className="text-xs text-muted-foreground">
            Verify you aren&apos;t blocking AI search bots while blocking
            training crawlers.
          </p>
        </div>
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={audit.isFetching}
          onClick={() => {
            if (!requested) setRequested(true)
            else void audit.refetch()
          }}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={audit.isFetching ? "animate-spin" : ""}
          />
          {data ? "Re-check" : "Run check"}
        </Button>
      </div>

      {!requested ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          Run a live check of <span className="mx-1 font-mono">/robots.txt</span>{" "}
          and <span className="mx-1 font-mono">/llms.txt</span> on your domain.
        </p>
      ) : audit.isPending ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          Checking robots.txt and llms.txt…
        </p>
      ) : audit.isError || !data ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          Could not check this domain right now.
        </p>
      ) : data.skippedReason ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          {data.skippedReason}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-muted/40 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">robots.txt</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
                {data.robotsTxt.found ? (
                  <>
                    <CheckCircle2Icon className="size-3.5 text-emerald-600" />
                    Found ({data.robotsTxt.status})
                  </>
                ) : (
                  <>
                    <AlertTriangleIcon className="size-3.5 text-amber-600" />
                    Not found ({data.robotsTxt.status ?? "unreachable"})
                  </>
                )}
              </div>
            </div>
            <div className="rounded-lg bg-muted/40 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">llms.txt</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
                {data.llmsTxt.found ? (
                  <>
                    <CheckCircle2Icon className="size-3.5 text-emerald-600" />
                    Found ({Math.max(1, Math.round(data.llmsTxt.bytes / 1024))}{" "}
                    KB)
                  </>
                ) : (
                  <>
                    <AlertTriangleIcon className="size-3.5 text-muted-foreground" />
                    Missing ({data.llmsTxt.status ?? "404"})
                  </>
                )}
              </div>
            </div>
          </div>

          {blockedSearchBots.length > 0 ? (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              <ShieldAlertIcon className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Search/citation bots blocked in robots.txt:{" "}
                <span className="font-mono">
                  {blockedSearchBots.map((bot) => bot.bot).join(", ")}
                </span>
              </span>
            </div>
          ) : null}

          <ul className="divide-y divide-border/50 text-xs">
            {data.bots.map((bot) => (
              <li
                key={bot.bot}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-mono">{bot.bot}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {bot.purpose === "search_index"
                      ? "Search"
                      : bot.purpose === "user_retrieval"
                        ? "Live cite"
                        : "Training"}
                  </span>
                </span>
                <span
                  className={
                    bot.status === "blocked"
                      ? bot.purpose === "training_crawl"
                        ? "font-medium text-muted-foreground"
                        : "font-medium text-destructive"
                      : bot.status === "allowed"
                        ? "font-medium text-emerald-700 dark:text-emerald-400"
                        : "text-muted-foreground"
                  }
                >
                  {bot.status === "blocked"
                    ? "Blocked"
                    : bot.status === "allowed"
                      ? "Allowed"
                      : "Default (allowed)"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function RecentAiSessionsCard({
  slug,
  siteId,
  sessions,
  now,
}: {
  slug: string
  siteId: string
  sessions: AiReport["recentSessions"]
  now: number
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-normal tracking-tight">
            Recent AI-referred visits
          </h2>
          <p className="text-xs text-muted-foreground">
            Humans who clicked through from an AI assistant.
          </p>
        </div>
        <Button asChild size="xs" variant="ghost">
          <Link to="/$slug/$siteId/replay" params={{ slug, siteId }}>
            <PlayIcon data-icon="inline-start" />
            All replays
          </Link>
        </Button>
      </div>

      {sessions.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          No human visits from ChatGPT, Claude, Perplexity, or Gemini in this
          range.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border/50">
          {sessions.map((row) => (
            <li
              key={row.sessionId}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <DimensionIcon dimension="source" value={row.source} />
                <span className="shrink-0 font-medium">
                  {dimensionLabel("source", row.source)}
                </span>
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {row.landingPath}
                </span>
                {row.converted ? (
                  <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                    Converted
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="font-mono tabular-nums">
                  {row.pageviewCount}p · {formatDurationMs(row.durationMs)}
                </span>
                <time
                  dateTime={new Date(row.startedAt).toISOString()}
                  className="font-mono tabular-nums"
                >
                  {formatRelative(row.startedAt, now)}
                </time>
                {row.recordingId ? (
                  <Button asChild size="xs" variant="outline">
                    <Link
                      to="/$slug/$siteId/replay"
                      params={{ slug, siteId }}
                      search={{ recordingId: row.recordingId }}
                    >
                      <PlayIcon data-icon="inline-start" />
                      Replay
                    </Link>
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function AiPage() {
  const { slug, siteId, range, search } = useSiteSearch()
  const [now] = useState(Date.now)
  const { data: report } = useSuspenseQuery(
    siteAiQueryOptions(slug, siteId, range, search.goal)
  )

  return (
    <div className="space-y-3 pb-24">
      <FunnelHero report={report} />

      <div className="grid gap-3 md:grid-cols-2">
        <ProvidersCard
          slug={slug}
          siteId={siteId}
          providers={report.providers}
          conversionLabel={report.conversionLabel}
        />
        <CrawlErrorsCard
          slug={slug}
          siteId={siteId}
          errors={report.errors}
          now={now}
        />
      </div>

      <PagesOpportunityCard
        slug={slug}
        siteId={siteId}
        pages={report.pages}
      />

      <div className="grid gap-3 md:grid-cols-2">
        <RecentAiSessionsCard
          slug={slug}
          siteId={siteId}
          sessions={report.recentSessions}
          now={now}
        />
        <ReadinessAuditCard slug={slug} siteId={siteId} />
      </div>
    </div>
  )
}
