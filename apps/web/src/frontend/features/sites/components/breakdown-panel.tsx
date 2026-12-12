import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { BadgeCheckIcon, DownloadIcon, InfoIcon } from "lucide-react"
import { Suspense, lazy, useMemo, useState } from "react"

import { Tooltip, TooltipTrigger, TooltipContent } from "@components/ui/tooltip"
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

import { formatShare } from "../lib/metrics"
import {
  siteStatsQueryOptions,
  type StatsFilters,
  type StatsRange,
} from "../api"
import { downloadCsv } from "../lib/csv"
import {
  breakdownKey,
  panelTabsForSearch,
  type Breakdown,
  type BreakdownPanelConfig,
  type BreakdownTab,
} from "../lib/panels"
import {
  parseFilterValues,
  type FilterKey,
  type SiteSearch,
} from "../lib/search"
import { dimensionLabel } from "../lib/dimension-labels"
import { DimensionIcon } from "./dimension-icon"
import { BreakdownBodySkeleton, MapSkeleton } from "./skeletons"

const CountriesMap = lazy(() =>
  import("./countries-map").then((mod) => ({ default: mod.CountriesMap }))
)

const visibleRows = 8

// Same height as the list header, rows, and view-all button.
function listSlotHeight(rowCount: number) {
  const shown = rowCount === 0 ? visibleRows : Math.min(rowCount, visibleRows)
  const header = 40
  const rows = shown * 30 + Math.max(0, shown - 1) * 2
  const viewAll = rowCount > visibleRows ? 28 : 0
  return header + rows + viewAll
}

type Row = {
  value: string
  count: number
  verified?: number
  aiFetches?: number
  aiReferrals?: number
  humanVisitors?: number
}

function isRequestBreakdown(dimension: Breakdown) {
  return dimension === "actor_purpose" || dimension === "http_status"
}

function statusTone(dimension: Breakdown, value: string) {
  if (dimension !== "http_status") return ""
  if (value === "403" || value === "429" || value.startsWith("5")) {
    return "text-destructive"
  }
  if (value === "404") return "text-[#b38748] dark:text-[#deb06c]"
  return ""
}

const actorColors: Record<string, string> = {
  human: "#7b9cd6",
  agent: "#72b89a",
  crawler: "#deb06c",
  bot: "#a4a6b0",
  unknown: "#d4d5dc",
}

function donutArcPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
) {
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0
  const x1 = cx + outerR * Math.cos(startAngle)
  const y1 = cy + outerR * Math.sin(startAngle)
  const x2 = cx + outerR * Math.cos(endAngle)
  const y2 = cy + outerR * Math.sin(endAngle)
  const x3 = cx + innerR * Math.cos(endAngle)
  const y3 = cy + innerR * Math.sin(endAngle)
  const x4 = cx + innerR * Math.cos(startAngle)
  const y4 = cy + innerR * Math.sin(startAngle)
  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    "Z",
  ].join(" ")
}

function ActorDonut({
  rows,
  activeValue,
  valueLabel,
  onSelect,
}: {
  rows: Row[]
  activeValue: string | undefined
  valueLabel: string
  onSelect: (key: FilterKey, value: string) => void
}) {
  const [hovered, setHovered] = useState<string | null>(null)
  const activeValues = new Set(parseFilterValues(activeValue))
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  const nonZero = rows.filter((row) => row.count > 0)

  const slices = useMemo(() => {
    if (total <= 0 || nonZero.length === 0) return []
    const minSweep = nonZero.length > 1 ? 0.04 : 0
    const rawSweeps = nonZero.map((row) => (row.count / total) * Math.PI * 2)
    const adjusted = rawSweeps.map((sweep) => Math.max(sweep, minSweep))
    const adjustedSum = adjusted.reduce((sum, sweep) => sum + sweep, 0)
    const scale = (Math.PI * 2) / adjustedSum

    let angle = -Math.PI / 2
    return nonZero.map((row, index) => {
      const sweep = adjusted[index]! * scale
      const start = angle
      const end = angle + sweep
      angle = end
      return {
        row,
        start,
        end,
        color: actorColors[row.value] ?? "#A1A1AA",
      }
    })
  }, [nonZero, total])

  const hoveredRow = hovered
    ? rows.find((row) => row.value === hovered)
    : undefined

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 pt-5 pb-2 sm:flex-row sm:items-center sm:px-2">
      <div className="relative flex size-40 shrink-0 items-center justify-center">
        <svg viewBox="0 0 180 180" className="size-full overflow-visible">
          {slices.length === 1 ? (
            <circle
              cx={90}
              cy={90}
              r={68}
              fill="none"
              stroke={slices[0]!.color}
              strokeWidth={24}
              className="cursor-pointer transition-opacity"
              onClick={() => onSelect("actor", slices[0]!.row.value)}
              onPointerEnter={() => setHovered(slices[0]!.row.value)}
              onPointerLeave={() => setHovered(null)}
            />
          ) : (
            slices.map((slice) => {
              const dimmed = hovered !== null && hovered !== slice.row.value
              return (
                <path
                  key={slice.row.value || "(none)"}
                  d={donutArcPath(90, 90, 80, 56, slice.start, slice.end)}
                  fill={slice.color}
                  stroke="var(--card)"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  className={cn(
                    "cursor-pointer transition-opacity duration-150",
                    dimmed && "opacity-30"
                  )}
                  onClick={() => onSelect("actor", slice.row.value)}
                  onPointerEnter={() => setHovered(slice.row.value)}
                  onPointerLeave={() => setHovered(null)}
                />
              )
            })
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-lg font-normal tracking-tight tabular-nums">
            {hoveredRow
              ? formatShare(hoveredRow.count, total)
              : total.toLocaleString()}
          </span>
          <span className="max-w-20 truncate text-[11px] text-muted-foreground">
            {hoveredRow
              ? dimensionLabel("actor_type", hoveredRow.value)
              : valueLabel.toLowerCase()}
          </span>
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-1">
        {rows.map((row) => {
          const selected = activeValues.has(row.value)
          const color = actorColors[row.value] ?? "#A1A1AA"
          const dimmed = hovered !== null && hovered !== row.value
          return (
            <li key={row.value || "(none)"}>
              <button
                type="button"
                onClick={() => onSelect("actor", row.value)}
                onPointerEnter={() => setHovered(row.value)}
                onPointerLeave={() => setHovered(null)}
                className={cn(
                  "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] transition-all hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  selected && "bg-accent",
                  dimmed && "opacity-50"
                )}
              >
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="truncate">
                    {dimensionLabel("actor_type", row.value)}
                  </span>
                  {row.verified && row.verified > 0 ? (
                    <BadgeCheckIcon
                      aria-label="Verified"
                      className="size-3.5 shrink-0 text-[#5a9a7d]"
                    />
                  ) : null}
                </span>
                <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                  {row.count.toLocaleString()}
                </span>
                <span className="w-11 shrink-0 text-right font-mono text-xs text-tertiary-foreground tabular-nums">
                  {formatShare(row.count, total)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function RowList({
  dimension,
  filterKey,
  rows,
  total,
  activeValue,
  valueLabel,
  onSelect,
}: {
  dimension: Breakdown
  filterKey: FilterKey
  rows: Row[]
  total: number
  activeValue: string | undefined
  valueLabel: string
  onSelect: (key: FilterKey, value: string) => void
}) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  const activeValues = new Set(parseFilterValues(activeValue))

  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border px-2 pb-1 text-xs text-muted-foreground">
        <span className="flex-1" />
        <span className="text-right">{valueLabel}</span>
        <span className="w-16 text-right">Share</span>
      </div>
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const selected = activeValues.has(row.value)
          return (
            <li key={row.value || "(none)"}>
              <button
                type="button"
                onClick={() => onSelect(filterKey, row.value)}
                className={`group relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? "bg-accent" : ""}`}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-md bg-muted transition-[width]"
                  style={{ width: `${(row.count / max) * 100}%` }}
                />
                <span className="relative flex min-w-0 flex-1 items-center gap-2">
                  <DimensionIcon dimension={dimension} value={row.value} />
                  <span
                    className={`truncate ${row.value ? statusTone(dimension, row.value) : "text-muted-foreground"} ${dimension === "http_status" ? "font-mono tabular-nums" : ""}`}
                  >
                    {dimensionLabel(dimension, row.value)}
                  </span>
                  {row.verified && row.verified > 0 ? (
                    <BadgeCheckIcon
                      aria-label="Verified"
                      className="size-3.5 shrink-0 text-[#5a9a7d]"
                    />
                  ) : null}
                </span>
                <span className="relative flex shrink-0 items-center justify-end font-mono tabular-nums">
                  <span className="text-right text-muted-foreground">
                    {row.count.toLocaleString()}
                  </span>
                  <span className="ml-3 w-16 text-right text-xs text-tertiary-foreground">
                    {formatShare(row.count, total)}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function AiFunnelList({
  rows,
  activeValue,
  onSelect,
}: {
  rows: Row[]
  activeValue: string | undefined
  onSelect: (key: FilterKey, value: string) => void
}) {
  const max = Math.max(
    1,
    ...rows.map((row) => (row.aiFetches ?? 0) + (row.aiReferrals ?? 0))
  )
  const activeValues = new Set(parseFilterValues(activeValue))

  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-2 border-b border-border px-2 pb-1 text-xs text-muted-foreground">
        <span className="flex-1">Page</span>
        <span className="w-16 text-right">AI fetch</span>
        <span className="w-16 text-right">AI ref</span>
        <span className="w-16 text-right">Humans</span>
      </div>
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const selected = activeValues.has(row.value)
          const total = (row.aiFetches ?? 0) + (row.aiReferrals ?? 0)
          return (
            <li key={row.value || "(none)"}>
              <button
                type="button"
                onClick={() => onSelect("path", row.value)}
                className={`group relative flex h-[30px] w-full items-center gap-2 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? "bg-accent" : ""}`}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-md bg-muted transition-[width]"
                  style={{ width: `${(total / max) * 100}%` }}
                />
                <span className="relative min-w-0 flex-1 truncate">
                  {row.value || "/"}
                </span>
                <span className="relative w-16 text-right font-mono text-muted-foreground tabular-nums">
                  {(row.aiFetches ?? 0).toLocaleString()}
                </span>
                <span className="relative w-16 text-right font-mono tabular-nums">
                  {(row.aiReferrals ?? 0).toLocaleString()}
                </span>
                <span className="relative w-16 text-right font-mono text-muted-foreground tabular-nums">
                  {(row.humanVisitors ?? 0).toLocaleString()}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function BreakdownBody({
  title,
  tab,
  slug,
  siteId,
  range,
  filters,
  search,
  valueLabel,
  onSelect,
}: {
  title: string
  tab: BreakdownTab
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
  search: SiteSearch
  valueLabel: string
  onSelect: (key: FilterKey, value: string) => void
}) {
  const dataKey = breakdownKey(tab)
  const { data } = useSuspenseQuery(
    siteStatsQueryOptions(slug, siteId, dataKey, range, filters)
  )

  const resolvedLabel = isRequestBreakdown(dataKey) ? "Requests" : valueLabel

  const rows = useMemo(
    () =>
      data.points.map((point) => ({
        value: point.series,
        count: isRequestBreakdown(dataKey) ? point.views : point.visitors,
        verified: point.verified,
        aiFetches: point.aiFetches,
        aiReferrals: point.aiReferrals,
        humanVisitors: point.humanVisitors,
      })),
    [data.points, dataKey]
  )

  function exportRows() {
    if (tab.view === "ai_funnel") {
      downloadCsv(
        `${siteId}-ai-funnel.csv`,
        ["path", "ai_fetches", "ai_referrals", "human_visitors"],
        rows.map((row) => [
          row.value,
          row.aiFetches ?? 0,
          row.aiReferrals ?? 0,
          row.humanVisitors ?? 0,
        ])
      )
      return
    }
    downloadCsv(
      `${siteId}-${dataKey}.csv`,
      [dataKey, resolvedLabel.toLowerCase()],
      rows.map((row) => [dimensionLabel(dataKey, row.value), row.count])
    )
  }

  if (tab.view === "map") {
    const height = listSlotHeight(rows.length)
    return (
      <div className="w-full" style={{ height }}>
        <Suspense fallback={<MapSkeleton height={height} />}>
          <CountriesMap
            points={rows.map((row) => ({
              series: row.value,
              value: row.count,
            }))}
            valueLabel="visitors"
            selected={parseFilterValues(search.country)}
            onSelect={(country) => onSelect("country", country)}
          />
        </Suspense>
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center py-8 text-center text-xs text-muted-foreground">
        No data in this range
      </p>
    )
  }

  const rowSum = rows.reduce((sum, row) => sum + row.count, 0)
  const shareTotal = isRequestBreakdown(dataKey)
    ? rowSum
    : data.visitors > 0
      ? data.visitors
      : rowSum

  const listProps = {
    dimension: dataKey,
    filterKey: tab.filterKey,
    total: shareTotal,
    activeValue:
      tab.filterKey === "actor" ? search.actor : search[tab.filterKey],
    valueLabel: resolvedLabel,
  }

  if (tab.view === "donut") {
    return (
      <ActorDonut
        rows={rows}
        activeValue={listProps.activeValue}
        valueLabel={resolvedLabel}
        onSelect={onSelect}
      />
    )
  }

  return (
    <div className="space-y-1">
      {tab.view === "ai_funnel" ? (
        <AiFunnelList
          rows={rows.slice(0, visibleRows)}
          activeValue={search.path}
          onSelect={onSelect}
        />
      ) : (
        <RowList
          {...listProps}
          rows={rows.slice(0, visibleRows)}
          onSelect={onSelect}
        />
      )}
      {rows.length > visibleRows ? (
        <Sheet>
          <SheetTrigger asChild>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              className="w-full text-muted-foreground"
            >
              {data.truncated ? "Top" : "View all"}{" "}
              {rows.length.toLocaleString()}
            </Button>
          </SheetTrigger>
          <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
            <SheetHeader className="flex-row items-start justify-between gap-2 pr-10">
              <div>
                <SheetTitle>
                  {title} · {tab.label}
                </SheetTitle>
                <SheetDescription>
                  {tab.view === "ai_funnel"
                    ? "Pages fetched by AI crawlers/agents alongside human AI referrals."
                    : `${resolvedLabel} in the selected range.`}
                </SheetDescription>
              </div>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={exportRows}
              >
                <DownloadIcon data-icon="inline-start" />
                CSV
              </Button>
            </SheetHeader>
            <div className="px-4 pb-6">
              {tab.view === "ai_funnel" ? (
                <AiFunnelList
                  rows={rows}
                  activeValue={search.path}
                  onSelect={onSelect}
                />
              ) : (
                <RowList {...listProps} rows={rows} onSelect={onSelect} />
              )}
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
      {data.truncated ? (
        <p className="px-2 text-xs text-muted-foreground">
          Showing the top {data.points.length}.
        </p>
      ) : null}
    </div>
  )
}

export function BreakdownPanel({
  panel,
  slug,
  siteId,
  range,
  filters,
  search,
  valueLabel = "Visitors",
  onSelect,
}: {
  panel: BreakdownPanelConfig
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
  search: SiteSearch
  valueLabel?: string
  onSelect: (key: FilterKey, value: string) => void
}) {
  const queryClient = useQueryClient()
  const tabs = panelTabsForSearch(panel, search)
  const [active, setActive] = useState(tabs[0]!.key)
  const tab = tabs.find((item) => item.key === active) ?? tabs[0]!
  const dataKey = breakdownKey(tab)
  const showTabs = tabs.length > 1
  const tabLabels = Object.fromEntries(
    tabs.map((item) => [item.key, item.label])
  ) as Record<BreakdownTab["key"], string>
  const title =
    panel.id === "sources" && search.referrer !== undefined
      ? `Sources · ${search.referrer || "(none)"}`
      : panel.id === "events" && search.prop !== undefined
        ? search.event !== undefined
          ? `Events · ${search.event} · ${search.prop}`
          : `Properties · ${search.prop}`
        : panel.id === "events" && search.event !== undefined
          ? `Events · ${search.event}`
          : panel.title

  const explanation =
    tab.key === "entry" || tab.key === "exit"
      ? `The ${tab.key === "entry" ? "first" : "last"} page of each matching visit can fall outside this period. Selecting a page filters by path anywhere in a visit.`
      : panel.id === "sources" && valueLabel === "Visitors"
        ? search.goal && search.goal_op !== "is_not"
          ? "A source gets credit if the visitor reached the goal at or after visiting from that source. Several sources can get credit for the same visitor."
          : "Each visitor counts once per source. Visitors can appear in several rows, so shares can add up to more than 100%."
        : null

  function prefetch(breakdown: Breakdown) {
    void queryClient
      .query(siteStatsQueryOptions(slug, siteId, breakdown, range, filters))
      .catch(() => undefined)
  }

  return (
    <section className="group/panel flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-normal tracking-tight">
          {title}
          {explanation && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`How ${tab.label} is counted`}
                  className="ml-1 inline-flex align-middle text-muted-foreground"
                >
                  <InfoIcon className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-64">
                {explanation}
              </TooltipContent>
            </Tooltip>
          )}
        </h2>
        {showTabs ? (
          <Segmented
            label={`${title} breakdown`}
            options={tabs.map((item) => item.key)}
            value={tab.key}
            labels={tabLabels}
            onChange={setActive}
            onHover={(key) => {
              const item = tabs.find((candidate) => candidate.key === key)
              if (item) prefetch(breakdownKey(item))
            }}
          />
        ) : null}
      </div>
      <Suspense
        fallback={
          tab.view === "map" ? <MapSkeleton /> : <BreakdownBodySkeleton />
        }
      >
        <BreakdownBody
          key={dataKey}
          title={title}
          tab={tab}
          slug={slug}
          siteId={siteId}
          range={range}
          filters={filters}
          search={search}
          valueLabel={valueLabel}
          onSelect={onSelect}
        />
      </Suspense>
    </section>
  )
}
