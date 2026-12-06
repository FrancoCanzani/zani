import {
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { BadgeCheckIcon, DownloadIcon } from "lucide-react"
import { Suspense, lazy, useMemo, useState } from "react"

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
  const shown =
    rowCount === 0 ? visibleRows : Math.min(rowCount, visibleRows)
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

function isPlainTextDimension(dimension: Breakdown) {
  return (
    dimension === "country" ||
    dimension === "source" ||
    dimension === "device" ||
    dimension === "actor_type" ||
    dimension === "actor_provider" ||
    dimension === "actor_purpose"
  )
}

function statusTone(dimension: Breakdown, value: string) {
  if (dimension !== "http_status") return ""
  if (value === "403" || value === "429" || value.startsWith("5")) {
    return "text-destructive"
  }
  if (value === "404") return "text-amber-600 dark:text-amber-400"
  return ""
}

function RowList({
  dimension,
  filterKey,
  rows,
  activeValue,
  valueLabel,
  onSelect,
}: {
  dimension: Breakdown
  filterKey: FilterKey
  rows: Row[]
  activeValue: string | undefined
  valueLabel: string
  onSelect: (key: FilterKey, value: string) => void
}) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  const activeValues = new Set(parseFilterValues(activeValue))

  return (
    <div>
      <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
        <span className="flex-1" />
        <span className="w-20 text-right">{valueLabel}</span>
      </div>
      <ul className="space-y-0.5">
        {rows.map((row) => {
          const selected = activeValues.has(row.value)
          return (
            <li key={row.value || "(none)"}>
              <button
                type="button"
                onClick={() => onSelect(filterKey, row.value)}
                className={`group relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? "bg-muted/70" : ""}`}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-md bg-foreground/[0.06] transition-[width]"
                  style={{ width: `${(row.count / max) * 100}%` }}
                />
                <span className="relative flex min-w-0 flex-1 items-center gap-2">
                  <DimensionIcon dimension={dimension} value={row.value} />
                  <span
                    className={`truncate ${row.value ? statusTone(dimension, row.value) : "text-muted-foreground"} ${isPlainTextDimension(dimension) ? "" : "font-mono"}`}
                  >
                    {dimensionLabel(dimension, row.value)}
                  </span>
                  {row.verified && row.verified > 0 ? (
                    <BadgeCheckIcon
                      aria-label="Verified"
                      className="size-3.5 shrink-0 text-emerald-600"
                    />
                  ) : null}
                </span>
                <span className="relative w-20 text-right font-mono text-muted-foreground tabular-nums">
                  {row.count.toLocaleString()}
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
      <div className="mt-3 mb-1 flex h-6 items-center gap-2 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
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
                className={`group relative flex h-[30px] w-full items-center gap-2 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${selected ? "bg-muted/70" : ""}`}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-md bg-foreground/[0.06] transition-[width]"
                  style={{ width: `${(total / max) * 100}%` }}
                />
                <span className="relative min-w-0 flex-1 truncate font-mono">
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

  const listProps = {
    dimension: dataKey,
    filterKey: tab.filterKey,
    activeValue:
      tab.filterKey === "actor"
        ? (search.actor ?? "human")
        : search[tab.filterKey],
    valueLabel: resolvedLabel,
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
              View all {rows.length.toLocaleString()}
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

  function prefetch(breakdown: Breakdown) {
    void queryClient
      .query(siteStatsQueryOptions(slug, siteId, breakdown, range, filters))
      .catch(() => undefined)
  }

  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/70 bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-medium tracking-tight">{title}</h2>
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
