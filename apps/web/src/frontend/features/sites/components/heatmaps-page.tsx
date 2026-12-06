import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState } from "react"

import { Segmented } from "@components/segmented"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/ui/select"

import {
  attentionHeatmapQueryOptions,
  clickHeatmapQueryOptions,
  heatmapPagesQueryOptions,
  scrollHeatmapQueryOptions,
  siteStatsQueryOptions,
  type ClickKind,
  type HeatmapActorType,
  type HeatmapFilters,
} from "../api"
import { useSiteSearch } from "../lib/use-site-search"
import {
  HeatmapStage,
  type HeatmapDevice,
  type HeatmapMode,
} from "./heatmap-stage"

const devices = ["desktop", "mobile", "tablet"] as const
const visitorOptions = ["all", "human", "agent"] as const

function isDevice(value: string | undefined): value is HeatmapDevice {
  return value === "desktop" || value === "mobile" || value === "tablet"
}

export function HeatmapsPage() {
  const {
    slug,
    siteId,
    range,
    filters,
    search,
    patchSearch,
    includeBots,
  } = useSiteSearch()
  const [actorType, setActorType] = useState<HeatmapActorType | undefined>()
  const [actorProvider, setActorProvider] = useState<string | undefined>()
  const [device, setDevice] = useState<HeatmapDevice>(
    isDevice(filters.device) ? filters.device : "desktop"
  )
  const [mode, setMode] = useState<HeatmapMode>("click")
  const [clickKind, setClickKind] = useState<ClickKind>("all")
  const activePageRef = useRef<HTMLButtonElement>(null)

  const siteQuery = useSuspenseQuery(
    siteStatsQueryOptions(slug, siteId, undefined, range, filters, includeBots)
  )
  const domain = siteQuery.data.site.domain

  const heatmapFilters: HeatmapFilters = {
    ...filters,
    device,
    ...(actorType ? { actor_type: actorType } : {}),
    ...(actorProvider ? { actor_provider: actorProvider } : {}),
  }

  const pagesQuery = useQuery(
    heatmapPagesQueryOptions(slug, siteId, range, heatmapFilters)
  )
  const pages = useMemo(
    () => pagesQuery.data?.pages ?? [],
    [pagesQuery.data?.pages]
  )
  const selectedPath =
    search.path && pages.some((row) => row.path === search.path)
      ? search.path
      : pages[0]?.path || ""

  useEffect(() => {
    const fallback = pages[0]?.path
    if (!fallback) return
    if (!search.path || !pages.some((row) => row.path === search.path)) {
      patchSearch({ path: fallback })
    }
  }, [pages, patchSearch, search.path])

  useEffect(() => {
    activePageRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    })
  }, [selectedPath])

  const clicksQuery = useQuery(
    clickHeatmapQueryOptions(slug, siteId, range, selectedPath, heatmapFilters)
  )
  const scrollQuery = useQuery(
    scrollHeatmapQueryOptions(slug, siteId, range, selectedPath, heatmapFilters)
  )
  const attentionQuery = useQuery(
    attentionHeatmapQueryOptions(
      slug,
      siteId,
      range,
      selectedPath,
      heatmapFilters
    )
  )

  const clickHeatmap = clicksQuery.data?.heatmap
  const scrollHeatmap = scrollQuery.data?.heatmap
  const attentionHeatmap = attentionQuery.data?.heatmap
  const loading =
    mode === "click"
      ? clicksQuery.isLoading
      : mode === "scroll"
        ? scrollQuery.isLoading
        : attentionQuery.isLoading

  const maxClicks = Math.max(1, ...pages.map((row) => row.clicks))
  const visitor =
    actorType === "human" || actorType === "agent" ? actorType : "all"

  return (
    <div className="space-y-3 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Heatmap"
            options={["click", "scroll", "attention"] as const}
            value={mode}
            labels={{ click: "Click", scroll: "Scroll", attention: "Attention" }}
            onChange={setMode}
          />
          {mode === "click" ? (
            <Select value={clickKind} onValueChange={(value) => setClickKind(value as ClickKind)}>
              <SelectTrigger size="xs" className="w-fit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="start">
                {(
                  [
                    ["all", "All clicks"],
                    ["dead", "Dead clicks"],
                    ["rage", "Rage clicks"],
                    ["error", "Error clicks"],
                    ["first", "First clicks"],
                    ["last", "Last clicks"],
                  ] as const
                ).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                    {clickHeatmap
                      ? ` · ${clickHeatmap.counts[value].toLocaleString()}`
                      : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Screen"
            options={devices}
            value={device}
            labels={{ desktop: "Desktop", mobile: "Mobile", tablet: "Tablet" }}
            onChange={setDevice}
          />
          <Segmented
            label="Visitors"
            options={visitorOptions}
            value={visitor}
            labels={{ all: "All", human: "Humans", agent: "Agents" }}
            onChange={(value) =>
              setActorType(value === "all" ? undefined : value)
            }
          />
          {clickHeatmap && clickHeatmap.byProvider.length > 0 ? (
            <Select
              value={actorProvider || "all"}
              onValueChange={(value) =>
                setActorProvider(value === "all" ? undefined : value)
              }
            >
              <SelectTrigger size="xs" className="w-fit">
                <SelectValue placeholder="Provider" />
              </SelectTrigger>
              <SelectContent position="popper" align="end">
                <SelectItem value="all">All providers</SelectItem>
                {clickHeatmap.byProvider.map((row) => (
                  <SelectItem key={row.provider} value={row.provider}>
                    {row.provider}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
        <div className="grid lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
          <div className="flex min-h-0 max-h-[min(42vh,480px)] flex-col border-b border-border/60 lg:max-h-none lg:border-r lg:border-b-0">
            <div className="flex h-6 shrink-0 items-center gap-3 border-b border-border/60 px-3.5 text-xs text-muted-foreground">
              <span className="flex-1">Page</span>
              <span className="w-14 text-right">Clicks</span>
            </div>
            <div className="min-h-0 flex-1 space-y-0.5 overflow-auto p-1.5">
              {pagesQuery.isLoading ? (
                <p className="px-2 py-4 text-[13px] text-muted-foreground">
                  Loading pages…
                </p>
              ) : null}
              {!pagesQuery.isLoading && pages.length === 0 ? (
                <p className="px-2 py-4 text-[13px] text-muted-foreground">
                  No {device} interactions in this range.
                </p>
              ) : null}
              {pages.map((row) => {
                const active = row.path === selectedPath
                return (
                  <button
                    key={row.path}
                    ref={active ? activePageRef : undefined}
                    type="button"
                    title={row.path}
                    onClick={() => patchSearch({ path: row.path })}
                    className={`relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                      active ? "bg-muted/70" : ""
                    }`}
                  >
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 rounded-md bg-foreground/[0.06] transition-[width]"
                      style={{ width: `${(row.clicks / maxClicks) * 100}%` }}
                    />
                    <span className="relative min-w-0 flex-1 truncate font-mono text-[12px]">
                      {row.path}
                    </span>
                    <span className="relative w-14 shrink-0 text-right font-mono text-[12px] tabular-nums text-muted-foreground">
                      {row.clicks.toLocaleString()}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {selectedPath ? (
            <HeatmapStage
              domain={domain}
              path={selectedPath}
              mode={mode}
              clickKind={clickKind}
              device={device}
              click={clickHeatmap}
              scroll={scrollHeatmap}
              attention={attentionHeatmap}
              loading={loading}
            />
          ) : (
            <p className="px-4 py-16 text-center text-[13px] text-muted-foreground">
              {pagesQuery.isLoading
                ? "Loading heatmaps…"
                : `No ${device} interactions in this range.`}
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
