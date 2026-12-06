import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useMemo, useState, type ReactNode } from "react"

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
import { Skeleton } from "@components/ui/skeleton"

import {
  actorsAnalyticsQueryOptions,
  changePercent,
  type ActorsAnalytics,
} from "../api"
import { parseFilterValues } from "../lib/search"
import { useSiteSearch } from "../lib/use-site-search"

const segments = ["all", "agent", "crawler", "bot"] as const
const visibleRows = 8

type Segment = (typeof segments)[number]
type ActorType = ActorsAnalytics["overview"][number]["actorType"]

const segmentLabels: Record<Segment, string> = {
  all: "All",
  agent: "Agents",
  crawler: "Crawlers",
  bot: "Bots",
}

const actorLabels: Record<ActorType, string> = {
  human: "Human",
  agent: "Agent",
  crawler: "Crawler",
  bot: "Bot",
  unknown: "Unknown",
}

const pageValueLabels: Record<Segment, string> = {
  all: "Non-human",
  agent: "Agents",
  crawler: "Crawlers",
  bot: "Bots",
}

function formatShare(value: number) {
  if (value <= 0) return "0%"
  if (value < 0.1) return `${(value * 100).toFixed(1)}%`
  return `${Math.round(value * 100)}%`
}

function formatRate(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "—"
  const percent = value * 100
  return `${percent < 10 ? percent.toFixed(1) : Math.round(percent)}%`
}

function formatDuration(ms: number | null) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  return `${Math.round(minutes / 60)}h`
}

function formatPages(value: number) {
  const rounded = Math.round(value * 10) / 10
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  return `${text} ${rounded === 1 ? "page" : "pages"} per journey`
}

function pageviewsFor(
  overview: ActorsAnalytics["overview"],
  actorType: ActorType,
  previous = false
) {
  const row = overview.find((item) => item.actorType === actorType)
  if (!row) return 0
  return previous ? row.previous.pageviews : row.pageviews
}

function nonHumanTypes(segment: Segment): ActorType[] {
  if (segment === "all") return ["agent", "crawler", "bot"]
  return [segment]
}

function namedProvider(provider: string) {
  return provider.trim().toLowerCase() !== "unknown"
}

const ratedActors = ["human", "agent", "crawler", "bot"] as const

function isRatedActor(
  value: string
): value is (typeof ratedActors)[number] {
  return (ratedActors as readonly string[]).includes(value)
}

type BarRow = {
  key: string
  label: string
  detail?: string
  value: number
  human?: number
  delta?: number | null
  fresh?: boolean
  selected?: boolean
  tone?: "signed" | "neutral"
}

function DeltaText({
  value,
  fresh,
  tone,
}: {
  value?: number | null
  fresh?: boolean
  tone: "signed" | "neutral"
}) {
  if (fresh) {
    return (
      <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
        new
      </span>
    )
  }
  if (value == null) return null
  const up = value > 0
  const down = value < 0
  const color =
    tone === "neutral" || value === 0
      ? "text-muted-foreground"
      : up
        ? "text-emerald-700"
        : "text-red-700"
  return (
    <span className={`font-mono text-[12px] tabular-nums ${color}`}>
      {up ? "↑" : down ? "↓" : ""}
      {Math.abs(value)}%
    </span>
  )
}

function BarRows({
  rows,
  valueLabel,
  humanLabel,
  showDelta,
  onSelect,
}: {
  rows: BarRow[]
  valueLabel: string
  humanLabel?: string
  showDelta?: boolean
  onSelect?: (key: string) => void
}) {
  const max = Math.max(1, ...rows.map((row) => row.value))

  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
        <span className="flex-1" />
        {humanLabel ? (
          <span className="w-16 text-right">{humanLabel}</span>
        ) : null}
        {showDelta ? <span className="w-12" /> : null}
        <span className="w-20 text-right">{valueLabel}</span>
      </div>
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const className = `relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] ${
            onSelect
              ? "transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              : ""
          } ${row.selected ? "bg-muted/70" : ""}`
          const body = (
            <>
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 rounded-md bg-foreground/[0.06] transition-[width]"
                style={{ width: `${(row.value / max) * 100}%` }}
              />
              <span className="relative flex min-w-0 flex-1 items-center gap-2">
                <span className="truncate font-mono" title={row.label}>
                  {row.label}
                </span>
                {row.detail ? (
                  <span className="max-w-[40%] shrink-0 truncate text-muted-foreground">
                    {row.detail}
                  </span>
                ) : null}
              </span>
              {humanLabel ? (
                <span className="relative w-16 shrink-0 text-right font-mono text-muted-foreground tabular-nums">
                  {row.human?.toLocaleString() ?? "—"}
                </span>
              ) : null}
              {showDelta ? (
                <span className="relative flex w-12 shrink-0 justify-end">
                  <DeltaText
                    value={row.delta}
                    fresh={row.fresh}
                    tone={row.tone ?? "neutral"}
                  />
                </span>
              ) : null}
              <span className="relative w-20 shrink-0 text-right font-mono text-muted-foreground tabular-nums">
                {row.value.toLocaleString()}
              </span>
            </>
          )
          return (
            <li key={row.key}>
              {onSelect ? (
                <button
                  type="button"
                  aria-pressed={row.selected}
                  onClick={() => onSelect(row.key)}
                  className={className}
                >
                  {body}
                </button>
              ) : (
                <div className={className}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function BarCard({
  title,
  description,
  rows,
  valueLabel,
  humanLabel,
  showDelta,
  empty,
  action,
  onSelect,
}: {
  title: string
  description?: string
  rows: BarRow[]
  valueLabel: string
  humanLabel?: string
  showDelta?: boolean
  empty: string
  action?: ReactNode
  onSelect?: (key: string) => void
}) {
  const shown = rows.slice(0, visibleRows)

  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/70 bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium tracking-tight">{title}</h2>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">{empty}</p>
      ) : (
        <div className="space-y-1">
          <BarRows
            rows={shown}
            valueLabel={valueLabel}
            humanLabel={humanLabel}
            showDelta={showDelta}
            onSelect={onSelect}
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
                <SheetHeader>
                  <SheetTitle>{title}</SheetTitle>
                  <SheetDescription>
                    {rows.length.toLocaleString()} rows in this range.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-6">
                  <BarRows
                    rows={rows}
                    valueLabel={valueLabel}
                    humanLabel={humanLabel}
                    showDelta={showDelta}
                    onSelect={onSelect}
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

function paceLine(
  summaries: ActorsAnalytics["journeys"]["summaries"],
  types: ActorType[]
) {
  const rows = summaries.filter((row) => types.includes(row.actorType))
  let pagesSum = 0
  let pagesWeight = 0
  let durationSum = 0
  let durationWeight = 0
  for (const row of rows) {
    if (row.pagesPerJourney != null && row.journeys > 0) {
      pagesSum += row.pagesPerJourney * row.journeys
      pagesWeight += row.journeys
    }
    if (row.averageDurationMs != null && row.journeys > 0) {
      durationSum += row.averageDurationMs * row.journeys
      durationWeight += row.journeys
    }
  }
  if (pagesWeight === 0) return null
  const duration =
    durationWeight > 0 ? formatDuration(durationSum / durationWeight) : null
  const pages = formatPages(pagesSum / pagesWeight)
  return duration ? `${pages} · ${duration}` : pages
}

function ActorsBody({
  data,
  goalId,
  selectedPaths,
  onPath,
}: {
  data: ActorsAnalytics
  goalId?: string
  selectedPaths: string[]
  onPath: (path: string) => void
}) {
  const [segment, setSegment] = useState<Segment>("all")
  const [provider, setProvider] = useState<string | null>(null)

  const humanPageviews = pageviewsFor(data.overview, "human")
  const previousHumanPageviews = pageviewsFor(data.overview, "human", true)
  const automatedPageviews =
    pageviewsFor(data.overview, "agent") +
    pageviewsFor(data.overview, "crawler") +
    pageviewsFor(data.overview, "bot")
  const previousAutomatedPageviews =
    pageviewsFor(data.overview, "agent", true) +
    pageviewsFor(data.overview, "crawler", true) +
    pageviewsFor(data.overview, "bot", true)
  const classified = humanPageviews + automatedPageviews
  const previousClassified = previousHumanPageviews + previousAutomatedPageviews
  const nonHumanShare = classified > 0 ? automatedPageviews / classified : 0
  const previousNonHumanShare =
    previousClassified > 0 ? previousAutomatedPageviews / previousClassified : 0

  const providerRows = useMemo(() => {
    return data.providers
      .filter(
        (row) =>
          namedProvider(row.provider) &&
          row.pageviews > 0 &&
          row.actorTypes.some((type) => nonHumanTypes(segment).includes(type))
      )
      .map((row) => ({
        key: row.provider,
        label: row.provider,
        value: row.pageviews,
        delta: changePercent(row.pageviews, row.previous.pageviews),
        fresh: row.previous.pageviews === 0 && row.pageviews > 0,
        selected: row.provider === provider,
        tone: row.provider === provider ? "signed" : "neutral",
      }))
      .sort((a, b) => b.value - a.value)
  }, [data.providers, provider, segment])

  const pageRows = useMemo(() => {
    return data.pages
      .map((row) => {
        const matched = provider
          ? row.providers.find((item) => item.provider === provider)
          : null
        const value = provider
          ? (matched?.pageviews ?? 0)
          : segment === "agent"
            ? row.agentPageviews
            : segment === "crawler"
              ? row.crawlerPageviews
              : segment === "bot"
                ? row.botPageviews
                : row.agentPageviews + row.crawlerPageviews + row.botPageviews
        const named = row.providers.find((item) => namedProvider(item.provider))
        return {
          key: row.path,
          label: row.path,
          detail: provider || segment !== "all" ? undefined : named?.provider,
          value,
          human: row.humanPageviews,
          selected: selectedPaths.includes(row.path),
        }
      })
      .filter((row) => row.value > 0)
      .sort((a, b) => b.value - a.value)
  }, [data.pages, provider, segment, selectedPaths])

  const journeyRows = useMemo(() => {
    const allowed = nonHumanTypes(segment)
    return data.journeys.paths
      .filter((row) => allowed.includes(row.actorType))
      .map((row) => ({
        key: `${row.sessionKind}:${row.actorType}:${row.entryPath}:${row.exitPath}`,
        label: `${row.entryPath} → ${row.exitPath}`,
        detail: segment === "all" ? actorLabels[row.actorType] : undefined,
        value: row.journeys,
        selected: selectedPaths.includes(row.entryPath),
        entry: row.entryPath,
      }))
      .sort((a, b) => b.value - a.value)
  }, [data.journeys.paths, segment, selectedPaths])

  const pace = paceLine(data.journeys.summaries, nonHumanTypes(segment))
  const goal = data.conversions.definitions.find((item) => item.id === goalId)
  const goalRates =
    goal && data.conversions.definitions.length === 1
      ? data.conversions.byActor.flatMap((row) => {
          if (!isRatedActor(row.actorType)) return []
          return [
            {
              actorType: row.actorType,
              conversionRate: row.conversionRate,
            },
          ]
        })
      : []

  if (data.totals.events === 0) {
    return (
      <section className="rounded-xl border border-border/70 bg-card px-4 py-16 text-center text-[13px] text-muted-foreground">
        No actor traffic in this range.
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
        <div className="flex flex-wrap gap-1 p-1.5">
          <Kpi
            label="Humans"
            value={humanPageviews.toLocaleString()}
            delta={changePercent(humanPageviews, previousHumanPageviews)}
            fresh={previousHumanPageviews === 0 && humanPageviews > 0}
            tone="signed"
          />
          <Kpi
            label="Agents & bots"
            value={automatedPageviews.toLocaleString()}
            delta={changePercent(
              automatedPageviews,
              previousAutomatedPageviews
            )}
            fresh={previousAutomatedPageviews === 0 && automatedPageviews > 0}
            tone="neutral"
          />
          <Kpi
            label="Non-human share"
            value={formatShare(nonHumanShare)}
            delta={changePercent(nonHumanShare, previousNonHumanShare)}
            fresh={previousNonHumanShare === 0 && nonHumanShare > 0}
            tone="neutral"
          />
        </div>
        {goal && goalRates.length > 0 ? (
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-border/60 px-3 py-2 text-xs text-muted-foreground">
            <span className="text-foreground">{goal.label}</span>
            {goalRates.map((row) => (
              <span key={row.actorType} className="font-mono tabular-nums">
                {actorLabels[row.actorType]}{" "}
                {formatRate(row.conversionRate)}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <BarCard
        title="Providers"
        rows={providerRows}
        valueLabel="Pageviews"
        showDelta
        empty="No named providers in this range."
        onSelect={(key) => setProvider((current) => (current === key ? null : key))}
        action={
          <Segmented
            label="Actor"
            options={segments}
            value={segment}
            labels={segmentLabels}
            onChange={(next) => {
              setSegment(next)
              setProvider((current) => {
                if (!current) return null
                const row = data.providers.find(
                  (item) => item.provider === current
                )
                if (
                  !row ||
                  !row.actorTypes.some((type) =>
                    nonHumanTypes(next).includes(type)
                  )
                ) {
                  return null
                }
                return current
              })
            }}
          />
        }
      />

      <div className="grid gap-3 md:grid-cols-2">
        <BarCard
          title="Pages"
          rows={pageRows}
          valueLabel={provider ? "Pageviews" : pageValueLabels[segment]}
          humanLabel="Humans"
          empty="No pages for this selection."
          onSelect={onPath}
        />
        <BarCard
          title="Journeys"
          description={pace ?? undefined}
          rows={journeyRows.map(({ entry: _entry, ...row }) => row)}
          valueLabel="Journeys"
          empty="No journeys for this selection."
          onSelect={(key) => {
            const row = journeyRows.find((item) => item.key === key)
            if (row) onPath(row.entry)
          }}
        />
      </div>
    </div>
  )
}

function Kpi({
  label,
  value,
  delta,
  fresh,
  tone,
}: {
  label: string
  value: string
  delta: number | null
  fresh: boolean
  tone: "signed" | "neutral"
}) {
  return (
    <div className="min-w-[6.5rem] flex-1 rounded-lg px-2.5 py-1.5 text-left">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-mono text-xl font-medium tracking-tight tabular-nums">
          {value}
        </span>
        <DeltaText value={delta} fresh={fresh} tone={tone} />
      </div>
    </div>
  )
}

function ActorsContent() {
  const { slug, siteId, range, filters, search, toggleFilter } = useSiteSearch()
  const { data } = useSuspenseQuery(
    actorsAnalyticsQueryOptions(slug, siteId, range, filters)
  )

  return (
    <div className="flex w-full flex-col gap-3 pb-24">
      <ActorsBody
        data={data}
        goalId={search.goal}
        selectedPaths={parseFilterValues(search.path)}
        onPath={(path) => toggleFilter("path", path)}
      />
    </div>
  )
}

export function ActorsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex w-full flex-col gap-3 pb-24">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
          <div className="grid gap-3 md:grid-cols-2">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        </div>
      }
    >
      <ActorsContent />
    </Suspense>
  )
}
