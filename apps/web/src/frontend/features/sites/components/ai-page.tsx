import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@components/ui/sheet"
import { formatRelative } from "@lib/utils"

import {
  siteAiAuditQueryOptions,
  siteAiQueryOptions,
  type AiReadinessAudit,
  type AiReport,
} from "../api"
import { downloadCsv } from "../lib/csv"
import { dimensionLabel } from "../lib/dimension-labels"
import { useSiteSearch } from "../lib/use-site-search"
import { DimensionIcon } from "./dimension-icon"

const visibleRows = 8

const platformModes = ["clicks", "citations", "indexed"] as const
type PlatformMode = (typeof platformModes)[number]
const platformModeLabels: Record<PlatformMode, string> = {
  clicks: "Clicks",
  citations: "Live fetches",
  indexed: "Indexed",
}

const pageModes = ["cited", "clicks", "no_clicks", "discovery"] as const
type PageMode = (typeof pageModes)[number]
const pageModeLabels: Record<PageMode, string> = {
  cited: "Fetched",
  clicks: "Clicks",
  no_clicks: "No clicks",
  discovery: "Discovery",
}

const accessModes = ["errors", "robots"] as const
type AccessMode = (typeof accessModes)[number]

function formatShare(count: number, total: number) {
  if (total <= 0 || count <= 0) return "0%"
  const pct = Math.min(100, (count / total) * 100)
  if (pct >= 0.1) return `${Math.round(pct * 10) / 10}%`
  if (pct >= 0.01) return `${Math.round(pct * 100) / 100}%`
  return "<0.01%"
}

function statusClass(status: string) {
  if (status === "403" || status === "429" || status.startsWith("5")) {
    return "text-destructive"
  }
  if (status === "404") return "text-[#b38748] dark:text-[#deb06c]"
  return "text-muted-foreground"
}

function SummaryStrip({ report }: { report: AiReport }) {
  const { summary, conversionLabel } = report

  const items = [
    {
      label: "Live fetches",
      value: summary.liveCitations.toLocaleString(),
    },
    {
      label: "AI clicks",
      value: summary.aiReferrals.toLocaleString(),
    },
    {
      label: conversionLabel,
      value: summary.aiConversions.toLocaleString(),
      badge:
        summary.aiConversionRate != null
          ? `${Math.round(summary.aiConversionRate * 1000) / 10}%`
          : undefined,
    },
    {
      label: "Crawl errors",
      value: summary.crawlErrors.toLocaleString(),
      tone: summary.crawlErrors > 0 ? "text-destructive" : "",
    },
  ]

  return (
    <section className="rounded-2xl border border-border bg-card p-1.5 shadow-card">
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="min-w-0 rounded-lg px-2.5 py-1.5">
            <div className="text-[11px] text-muted-foreground">
              {item.label}
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span
                className={cn(
                  "font-mono text-xl font-medium tracking-tight tabular-nums",
                  item.tone
                )}
              >
                {item.value}
              </span>
              {item.badge ? (
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function platformMetric(row: AiReport["providers"][number], mode: PlatformMode) {
  switch (mode) {
    case "clicks":
      return row.referrals
    case "citations":
      return row.liveCitations
    case "indexed":
      return row.indexCrawls
  }
}

function PlatformsCard({
  slug,
  siteId,
  providers,
}: {
  slug: string
  siteId: string
  providers: AiReport["providers"]
}) {
  const [mode, setMode] = useState<PlatformMode>("clicks")

  const rows = useMemo(
    () =>
      providers
        .map((row) => ({ row, count: platformMetric(row, mode) }))
        .filter((item) => item.count > 0)
        .sort((a, b) => b.count - a.count),
    [providers, mode]
  )

  const max = Math.max(1, ...rows.map((item) => item.count))
  const total = rows.reduce((sum, item) => sum + item.count, 0)

  return (
    <section className="group/panel flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">Platforms</h2>
        <Segmented
          label="Platform metric"
          options={platformModes}
          value={mode}
          labels={platformModeLabels}
          onChange={setMode}
        />
      </div>

      {rows.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          No AI {platformModeLabels[mode].toLowerCase()} in this range.
        </p>
      ) : (
        <div>
          <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border px-2 pb-1 text-xs text-muted-foreground">
            <span className="flex-1" />
            <span className="text-right">{platformModeLabels[mode]}</span>
          </div>
          <ul className="space-y-0.5">
            {rows.map(({ row, count }) => (
              <li key={row.provider}>
                <Link
                  to="/$slug/$siteId"
                  params={{ slug, siteId }}
                  search={(prev) => ({
                    ...prev,
                    source: mode === "clicks" ? row.source : undefined,
                    actor: mode === "clicks" ? "human" : "all",
                    actor_provider: mode === "clicks" ? undefined : row.provider,
                  })}
                  className="group relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 rounded-md bg-muted transition-[width]"
                    style={{ width: `${(count / max) * 100}%` }}
                  />
                  <span className="relative flex min-w-0 flex-1 items-center gap-2">
                    <DimensionIcon dimension="source" value={row.source} />
                    <span className="truncate">{row.label}</span>
                    {row.verified > 0 ? (
                      <BadgeCheckIcon
                        aria-label="Verified bot"
                        className="size-3.5 shrink-0 text-[#5a9a7d]"
                      />
                    ) : null}
                  </span>
                  <span className="relative flex shrink-0 items-center justify-end font-mono tabular-nums">
                    <span className="text-right text-muted-foreground">
                      {count.toLocaleString()}
                    </span>
                    <span className="ml-0 w-0 overflow-hidden text-right text-xs text-tertiary-foreground opacity-0 transition-all duration-150 can-hover:group-hover/panel:ml-2 can-hover:group-hover/panel:w-11 can-hover:group-hover/panel:opacity-100">
                      {formatShare(count, total)}
                    </span>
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

function pageMetric(row: AiReport["pages"][number], mode: PageMode) {
  switch (mode) {
    case "cited":
    case "no_clicks":
      return row.liveCitations
    case "clicks":
      return row.referrals
    case "discovery":
      return row.indexCrawls + row.liveCitations + row.trainingCrawls
  }
}

function pageColumnLabel(mode: PageMode) {
  switch (mode) {
    case "cited":
    case "no_clicks":
      return "Fetches"
    case "clicks":
      return "Clicks"
    case "discovery":
      return "Fetches"
  }
}

function PageRows({
  slug,
  siteId,
  rows,
  max,
  total,
  label,
  alwaysShowShare = false,
}: {
  slug: string
  siteId: string
  rows: Array<{ row: AiReport["pages"][number]; count: number }>
  max: number
  total: number
  label: string
  alwaysShowShare?: boolean
}) {
  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border px-2 pb-1 text-xs text-muted-foreground">
        <span className="flex-1" />
        <span className="text-right">{label}</span>
      </div>
      <ul className="space-y-0.5">
        {rows.map(({ row, count }) => (
          <li key={row.path}>
            <Link
              to="/$slug/$siteId"
              params={{ slug, siteId }}
              search={(prev) => ({
                ...prev,
                path: row.path,
                actor: "all",
              })}
              className="group relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 rounded-md bg-muted transition-[width]"
                style={{ width: `${(count / max) * 100}%` }}
              />
              <span className="relative min-w-0 flex-1 truncate">
                {row.path || "/"}
              </span>
              <span className="relative flex shrink-0 items-center justify-end font-mono tabular-nums">
                <span className="text-right text-muted-foreground">
                  {count.toLocaleString()}
                </span>
                <span
                  className={cn(
                    "overflow-hidden text-right text-xs text-tertiary-foreground transition-all duration-150",
                    alwaysShowShare
                      ? "ml-2 w-11 opacity-100"
                      : "ml-0 w-0 opacity-0 can-hover:group-hover/panel:ml-2 can-hover:group-hover/panel:w-11 can-hover:group-hover/panel:opacity-100"
                  )}
                >
                  {formatShare(count, total)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PagesCard({
  slug,
  siteId,
  pages,
}: {
  slug: string
  siteId: string
  pages: AiReport["pages"]
}) {
  const [mode, setMode] = useState<PageMode>("cited")

  const rows = useMemo(() => {
    const filtered = pages.filter((row) => {
      switch (mode) {
        case "cited":
          return row.liveCitations > 0
        case "clicks":
          return row.referrals > 0
        case "no_clicks":
          return row.liveCitations > 0 && row.referrals === 0
        case "discovery":
          return row.isDiscoveryFile
      }
    })
    return filtered
      .map((row) => ({ row, count: pageMetric(row, mode) }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
  }, [pages, mode])

  const max = Math.max(1, ...rows.map((item) => item.count))
  const total = rows.reduce((sum, item) => sum + item.count, 0)
  const label = pageColumnLabel(mode)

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
      rows.map(({ row }) => [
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
    <section className="group/panel flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">Pages</h2>
        <Segmented
          label="Page metric"
          options={pageModes}
          value={mode}
          labels={pageModeLabels}
          onChange={setMode}
        />
      </div>

      {rows.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          {mode === "no_clicks"
            ? "No fetched pages without clicks."
            : mode === "discovery"
              ? "No fetches for /llms.txt, /robots.txt, or /sitemap.xml yet."
              : "No data in this range."}
        </p>
      ) : (
        <div className="space-y-1">
          <PageRows
            slug={slug}
            siteId={siteId}
            rows={rows.slice(0, visibleRows)}
            max={max}
            total={total}
            label={label}
          />
          {rows.length > visibleRows ? (
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  className="w-full text-muted-foreground"
                >
                  View all {rows.length.toLocaleString()}
                </Button>
              </SheetTrigger>
              <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
                <SheetHeader className="flex-row items-start justify-between gap-2 pr-10">
                  <div>
                    <SheetTitle>
                      Pages · {pageModeLabels[mode]}
                    </SheetTitle>
                    <SheetDescription>
                      {label} in the selected range.
                    </SheetDescription>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={exportCsv}
                  >
                    <DownloadIcon data-icon="inline-start" />
                    CSV
                  </Button>
                </SheetHeader>
                <div className="px-4 pb-6">
                  <PageRows
                    slug={slug}
                    siteId={siteId}
                    rows={rows}
                    max={max}
                    total={total}
                    label={label}
                    alwaysShowShare
                  />
                </div>
              </SheetContent>
            </Sheet>
          ) : null}
        </div>
      )}
    </section>
  )
}

function ErrorRows({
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
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-2 border-b border-border px-2 pb-1 text-xs text-muted-foreground">
        <span className="w-9">Code</span>
        <span className="flex-1">Page</span>
        <span className="text-right">Hits</span>
      </div>
      <ul className="space-y-0.5">
        {errors.map((row) => (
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
              className="flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                className={cn(
                  "w-9 shrink-0 font-mono text-xs font-medium tabular-nums",
                  statusClass(row.status)
                )}
              >
                {row.status}
              </span>
              <span className="min-w-0 flex-1 truncate">{row.path}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {row.provider
                  ? dimensionLabel("actor_provider", row.provider)
                  : "Bot"}
              </span>
              <span className="w-8 shrink-0 text-right font-mono text-muted-foreground tabular-nums">
                {row.count.toLocaleString()}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function RobotsPanel({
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

  if (!requested) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
        <p className="text-xs text-muted-foreground">
          Check /robots.txt and /llms.txt on your domain.
        </p>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() => setRequested(true)}
        >
          Run check
        </Button>
      </div>
    )
  }

  if (audit.isPending) {
    return (
      <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
        Checking robots.txt and llms.txt…
      </p>
    )
  }

  if (audit.isError || !data) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
        <p className="text-xs text-muted-foreground">
          Could not check this domain right now.
        </p>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() => void audit.refetch()}
        >
          Retry
        </Button>
      </div>
    )
  }

  if (data.skippedReason) {
    return (
      <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
        {data.skippedReason}
      </p>
    )
  }

  return (
    <div className="mt-3 space-y-3">
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-2 gap-2">
          <div className="rounded-lg bg-muted px-2.5 py-2">
            <div className="text-[11px] text-muted-foreground">robots.txt</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
              {data.robotsTxt.found ? (
                <>
                  <CheckCircle2Icon className="size-3.5 text-[#5a9a7d]" />
                  Found{" "}
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {data.robotsTxt.status}
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangleIcon className="size-3.5 text-[#c7954f]" />
                  Not found
                </>
              )}
            </div>
          </div>
          <div className="rounded-lg bg-muted px-2.5 py-2">
            <div className="text-[11px] text-muted-foreground">llms.txt</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
              {data.llmsTxt.found ? (
                <>
                  <CheckCircle2Icon className="size-3.5 text-[#5a9a7d]" />
                  Found{" "}
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {Math.max(1, Math.round(data.llmsTxt.bytes / 1024))} KB
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangleIcon className="size-3.5 text-muted-foreground" />
                  Missing
                </>
              )}
            </div>
          </div>
        </div>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label="Re-check robots.txt and llms.txt"
          disabled={audit.isFetching}
          onClick={() => void audit.refetch()}
        >
          <RefreshCwIcon className={audit.isFetching ? "animate-spin" : ""} />
        </Button>
      </div>

      {blockedSearchBots.length > 0 ? (
        <div className="flex items-start gap-2 rounded-lg border border-[#e8cfcf] bg-[#f6ebeb] px-2.5 py-2 text-xs text-destructive dark:border-destructive/30 dark:bg-destructive/15">
          <ShieldAlertIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Blocked search bots:{" "}
            <span className="font-medium">
              {blockedSearchBots.map((bot) => bot.bot).join(", ")}
            </span>
          </span>
        </div>
      ) : null}

      <ul className="divide-y divide-border text-xs">
        {data.bots.map((bot) => (
          <li
            key={bot.bot}
            className="flex items-center justify-between gap-2 py-1.5"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate">{bot.bot}</span>
              <span className="text-[11px] text-muted-foreground">
                {bot.purpose === "search_index"
                  ? "Search"
                  : bot.purpose === "user_retrieval"
                    ? "Live fetch"
                    : "Training"}
              </span>
            </span>
            <span
              className={
                bot.status === "blocked"
                  ? bot.purpose === "training_crawl"
                    ? "text-muted-foreground"
                    : "font-medium text-destructive"
                  : bot.status === "allowed"
                    ? "text-[#4f8b70] dark:text-[#7ec2a5]"
                    : "text-muted-foreground"
              }
            >
              {bot.status === "blocked"
                ? "Blocked"
                : bot.status === "allowed"
                  ? "Allowed"
                  : "Default"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function AccessCard({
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
  const [mode, setMode] = useState<AccessMode>("errors")
  const labels: Record<AccessMode, string> = {
    errors: errors.length > 0 ? `Errors (${errors.length})` : "Errors",
    robots: "Robots",
  }

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">Access</h2>
        <Segmented
          label="Access view"
          options={accessModes}
          value={mode}
          labels={labels}
          onChange={setMode}
        />
      </div>

      {mode === "errors" ? (
        errors.length === 0 ? (
          <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
            No 4xx/5xx responses to AI bots in this range.
          </p>
        ) : (
          <div className="space-y-1">
            <ErrorRows
              slug={slug}
              siteId={siteId}
              errors={errors.slice(0, visibleRows)}
              now={now}
            />
            {errors.length > visibleRows ? (
              <Sheet>
                <SheetTrigger asChild>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    className="w-full text-muted-foreground"
                  >
                    View all {errors.length.toLocaleString()}
                  </Button>
                </SheetTrigger>
                <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
                  <SheetHeader>
                    <SheetTitle>Access · Errors</SheetTitle>
                    <SheetDescription>
                      Non-2xx responses returned to AI bots.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-6">
                    <ErrorRows
                      slug={slug}
                      siteId={siteId}
                      errors={errors}
                      now={now}
                    />
                  </div>
                </SheetContent>
              </Sheet>
            ) : null}
          </div>
        )
      ) : (
        <RobotsPanel slug={slug} siteId={siteId} />
      )}
    </section>
  )
}

function RecentVisitsCard({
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
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">
          Recent visits
        </h2>
        <Button asChild size="xs" variant="ghost" className="text-muted-foreground">
          <Link to="/$slug/$siteId/replay" params={{ slug, siteId }}>
            Replays
          </Link>
        </Button>
      </div>

      {sessions.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
          No AI-referred visits in this range.
        </p>
      ) : (
        <div className="mt-3">
          <ul className="space-y-0.5">
            {sessions.slice(0, visibleRows).map((row) => (
              <li
                key={row.sessionId}
                className="flex h-[32px] items-center gap-2 rounded-md px-2 text-[13px] transition-colors hover:bg-secondary"
              >
                <DimensionIcon dimension="source" value={row.source} />
                <span className="shrink-0">
                  {dimensionLabel("source", row.source)}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {row.landingPath}
                </span>
                {row.converted ? (
                  <span className="shrink-0 rounded bg-[#eaf3ee] px-1.5 py-0.5 text-[10px] font-medium text-[#4f8b70] dark:bg-[#192620] dark:text-[#7ec2a5]">
                    Converted
                  </span>
                ) : null}
                <time
                  dateTime={new Date(row.startedAt).toISOString()}
                  className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
                >
                  {formatRelative(row.startedAt, now)}
                </time>
                {row.recordingId ? (
                  <Link
                    to="/$slug/$siteId/replay"
                    params={{ slug, siteId }}
                    search={{ recordingId: row.recordingId }}
                    aria-label="Watch replay"
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <PlayIcon className="size-3" />
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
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
      <SummaryStrip report={report} />

      <div className="grid gap-3 md:grid-cols-2">
        <PlatformsCard
          slug={slug}
          siteId={siteId}
          providers={report.providers}
        />
        <PagesCard
          slug={slug}
          siteId={siteId}
          pages={report.pages}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <AccessCard
          slug={slug}
          siteId={siteId}
          errors={report.errors}
          now={now}
        />
        <RecentVisitsCard
          slug={slug}
          siteId={siteId}
          sessions={report.recentSessions}
          now={now}
        />
      </div>
    </div>
  )
}
