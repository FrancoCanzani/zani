import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useEffect, useMemo, useRef, useState } from "react"

import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/ui/select"

import {
  clickHeatmapQueryOptions,
  heatmapPagesQueryOptions,
  scrollHeatmapQueryOptions,
  siteStatsQueryOptions,
  type HeatmapActorType,
  type HeatmapFilters,
} from "../api"
import { useSiteSearch } from "../lib/use-site-search"
import { ClickHeatmapCanvas } from "./click-heatmap"
import { PageHeader } from "./page-header"
import { ScrollHeatmapChart } from "./scroll-heatmap"

export function HeatmapsPage() {
  const {
    slug,
    siteId,
    range,
    filters,
    search,
    patchSearch,
    includeBots,
    includeSimulated,
  } = useSiteSearch()
  const [actorType, setActorType] = useState<HeatmapActorType | undefined>()
  const [actorProvider, setActorProvider] = useState<string | undefined>()
  const [panel, setPanel] = useState<"clicks" | "scroll">("clicks")
  const activePageRef = useRef<HTMLButtonElement>(null)

  const siteQuery = useSuspenseQuery(
    siteStatsQueryOptions(
      slug,
      siteId,
      undefined,
      range,
      filters,
      includeBots,
      includeSimulated
    )
  )
  const domain = siteQuery.data.site.domain

  const heatmapFilters: HeatmapFilters = {
    ...filters,
    ...(actorType ? { actor_type: actorType } : {}),
    ...(actorProvider ? { actor_provider: actorProvider } : {}),
  }

  const pagesQuery = useQuery(
    heatmapPagesQueryOptions(
      slug,
      siteId,
      range,
      heatmapFilters,
      includeSimulated
    )
  )
  const pages = useMemo(
    () => pagesQuery.data?.pages ?? [],
    [pagesQuery.data?.pages]
  )
  const selectedPath =
    search.path && pages.some((row) => row.path === search.path)
      ? search.path
      : pages[0]?.path || search.path || ""

  useEffect(() => {
    if (!search.path && pages[0]?.path) {
      patchSearch({ path: pages[0].path })
    }
  }, [pages, patchSearch, search.path])

  useEffect(() => {
    activePageRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    })
  }, [selectedPath])

  const clicksQuery = useQuery(
    clickHeatmapQueryOptions(
      slug,
      siteId,
      range,
      selectedPath,
      heatmapFilters,
      includeSimulated
    )
  )
  const scrollQuery = useQuery(
    scrollHeatmapQueryOptions(
      slug,
      siteId,
      range,
      selectedPath,
      heatmapFilters,
      includeSimulated
    )
  )

  const clickHeatmap = clicksQuery.data?.heatmap
  const scrollHeatmap = scrollQuery.data?.heatmap
  const scrollDepthForPreview =
    actorType === "agent"
      ? (scrollHeatmap?.byActor.find((row) => row.actorType === "agent")
          ?.medianDepth ?? scrollHeatmap?.medianDepth)
      : (scrollHeatmap?.medianDepth ?? null)

  return (
    <div className="space-y-6 pb-24">
      <PageHeader
        title="Heatmaps"
        description="Click density and scroll depth over a live preview of the page. Pointer clicks with reliable coordinates appear on the map."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={includeSimulated ? "secondary" : "outline"}
              aria-pressed={includeSimulated}
              title="Playground and Simulate data are hidden by default."
              onClick={() =>
                patchSearch({
                  simulated: includeSimulated ? undefined : true,
                  ...(includeSimulated
                    ? { simulation_id: undefined, path: undefined }
                    : {}),
                })
              }
            >
              {includeSimulated ? "Simulated included" : "Include simulated"}
            </Button>
            <Select
              value={actorType || "all"}
              onValueChange={(value) =>
                setActorType(
                  value === "all" ? undefined : (value as HeatmapActorType)
                )
              }
            >
              <SelectTrigger size="sm" className="w-[160px]">
                <SelectValue placeholder="Actor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All browsers</SelectItem>
                <SelectItem value="human">Humans</SelectItem>
                <SelectItem value="agent">Browser agents</SelectItem>
              </SelectContent>
            </Select>
            {clickHeatmap && clickHeatmap.byProvider.length > 0 ? (
              <Select
                value={actorProvider || "all"}
                onValueChange={(value) =>
                  setActorProvider(value === "all" ? undefined : value)
                }
              >
                <SelectTrigger size="sm" className="w-[160px]">
                  <SelectValue placeholder="Provider" />
                </SelectTrigger>
                <SelectContent>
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
        }
      />

      {filters.simulation_id ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2 text-sm">
          <p className="text-muted-foreground">
            Filtered to simulation{" "}
            <span className="font-mono text-[12px] text-foreground">
              {filters.simulation_id}
            </span>
          </p>
          <Button asChild size="xs" variant="outline">
            <Link
              to="/$slug/$siteId/playground/$simulationId"
              params={{
                slug,
                siteId,
                simulationId: filters.simulation_id,
              }}
            >
              Open simulation
            </Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:items-start">
        <section className="lg:sticky lg:top-4 lg:self-start">
          <div className="overflow-hidden rounded-xl border border-border/70 bg-background">
            <div className="border-b border-border/60 px-3 py-2">
              <p className="text-[12px] font-medium text-muted-foreground">
                Pages with interactions
              </p>
            </div>
            <div className="max-h-[min(70vh,640px)] space-y-1 overflow-y-auto p-2">
              {pages.length === 0 && !pagesQuery.isLoading ? (
                <div className="space-y-3 rounded-lg border border-dashed border-border/70 px-3 py-6 text-sm text-muted-foreground">
                  {includeSimulated ? (
                    <p>
                      No click or scroll interactions in this range. Run a
                      Playground browser scenario, or enable interaction
                      tracking on the live site.
                    </p>
                  ) : (
                    <>
                      <p>
                        No live interactions in this range. Playground traffic
                        is hidden until you include simulated data.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => patchSearch({ simulated: true })}
                      >
                        Include simulated
                      </Button>
                    </>
                  )}
                </div>
              ) : null}
              {pagesQuery.isLoading ? (
                <p className="px-2 py-4 text-sm text-muted-foreground">
                  Loading pages…
                </p>
              ) : null}
              {pages.map((row) => {
                const active = row.path === selectedPath
                return (
                  <button
                    key={row.path}
                    ref={active ? activePageRef : undefined}
                    type="button"
                    onClick={() => patchSearch({ path: row.path })}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition ${
                      active
                        ? "bg-foreground text-background"
                        : "hover:bg-foreground/[0.04]"
                    }`}
                  >
                    <p className="truncate font-mono text-[12px]">{row.path}</p>
                    <p
                      className={`mt-1 text-[11px] ${
                        active ? "text-background/70" : "text-muted-foreground"
                      }`}
                    >
                      {row.clicks} clicks · {row.sessions} sessions
                    </p>
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-5">
          {!selectedPath ? (
            <p className="rounded-xl border border-dashed border-border/70 px-4 py-16 text-center text-sm text-muted-foreground">
              Select a page to inspect heatmaps.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-lg border border-border/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPanel("clicks")}
                    className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition ${
                      panel === "clicks"
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Clicks
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanel("scroll")}
                    className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition ${
                      panel === "scroll"
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Scroll
                  </button>
                </div>
                {panel === "clicks" && clickHeatmap ? (
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">
                      {clickHeatmap.plotted} plotted / {clickHeatmap.clicks}{" "}
                      clicks
                    </Badge>
                    <Badge variant="outline">
                      {clickHeatmap.plottedSessions} of {clickHeatmap.sessions}{" "}
                      sessions
                    </Badge>
                    {clickHeatmap.excluded > 0 ? (
                      <Badge
                        variant="outline"
                        title="Programmatic, keyboard, or missing coordinates"
                      >
                        {clickHeatmap.excluded} not plotted
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
                {panel === "scroll" && scrollHeatmap ? (
                  <Badge variant="outline">
                    {scrollHeatmap.sessions} sessions
                  </Badge>
                ) : null}
              </div>

              {panel === "clicks" ? (
                <div className="space-y-4">
                  {clicksQuery.isLoading ? (
                    <p className="text-sm text-muted-foreground">
                      Loading clicks…
                    </p>
                  ) : null}
                  {clickHeatmap && clickHeatmap.plotted === 0 ? (
                    <p className="rounded-xl border border-dashed border-border/70 px-3 py-8 text-sm text-muted-foreground">
                      {clickHeatmap.clicks === 0
                        ? "No click interactions for this page in the selected range."
                        : "No pointer clicks with reliable coordinates. Programmatic and keyboard interactions stay in the element table below and are not drawn on the map."}
                    </p>
                  ) : null}
                  {clickHeatmap && clickHeatmap.plotted > 0 ? (
                    <ClickHeatmapCanvas
                      heatmap={clickHeatmap}
                      domain={domain}
                    />
                  ) : null}

                  {clickHeatmap && clickHeatmap.elements.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-border/70">
                      <table className="w-full text-left text-[12px]">
                        <thead className="border-b border-border/70 text-[11px] text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 font-medium">Element</th>
                            <th className="px-3 py-2 font-medium">Clicks</th>
                            <th className="px-3 py-2 font-medium">Sessions</th>
                            <th className="px-3 py-2 font-medium">Sources</th>
                          </tr>
                        </thead>
                        <tbody>
                          {clickHeatmap.elements.slice(0, 12).map((row) => (
                            <tr
                              key={`${row.tag}:${row.id}:${row.label}:${row.cls}`}
                              className="border-b border-border/50 last:border-0"
                            >
                              <td className="max-w-[16rem] truncate px-3 py-2 font-mono">
                                {row.tag}
                                {row.id ? `#${row.id}` : ""}
                                {row.label ? ` · ${row.label}` : ""}
                              </td>
                              <td className="px-3 py-2 font-mono tabular-nums">
                                {row.count}
                              </td>
                              <td className="px-3 py-2 font-mono tabular-nums">
                                {row.sessions}
                              </td>
                              <td className="px-3 py-2 font-mono text-muted-foreground">
                                {[
                                  row.sources.pointer
                                    ? `pointer ${row.sources.pointer}`
                                    : "",
                                  row.sources.keyboard
                                    ? `keyboard ${row.sources.keyboard}`
                                    : "",
                                  row.sources.programmatic
                                    ? `programmatic ${row.sources.programmatic}`
                                    : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}

                  {clickHeatmap && clickHeatmap.byActor.length > 1 ? (
                    <div className="flex flex-wrap gap-2">
                      {clickHeatmap.byActor.map((row) => (
                        <Button
                          key={row.actorType}
                          type="button"
                          size="sm"
                          variant={
                            actorType === row.actorType ? "default" : "outline"
                          }
                          onClick={() =>
                            setActorType(
                              actorType === row.actorType
                                ? undefined
                                : (row.actorType as HeatmapActorType)
                            )
                          }
                        >
                          {row.actorType}: {row.plotted}/{row.clicks}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-4">
                  {scrollQuery.isLoading ? (
                    <p className="text-sm text-muted-foreground">
                      Loading scroll…
                    </p>
                  ) : null}
                  {scrollHeatmap && scrollHeatmap.sessions === 0 ? (
                    <p className="rounded-xl border border-dashed border-border/70 px-3 py-8 text-sm text-muted-foreground">
                      No scroll milestones for this page in the selected range.
                    </p>
                  ) : null}
                  {scrollHeatmap && scrollHeatmap.sessions > 0 ? (
                    <ClickHeatmapCanvas
                      heatmap={
                        clickHeatmap
                          ? {
                              ...clickHeatmap,
                              grid: { ...clickHeatmap.grid, cells: [] },
                              plotted: 0,
                            }
                          : {
                              path: selectedPath,
                              clicks: 0,
                              sessions: 0,
                              plotted: 0,
                              plottedSessions: 0,
                              excluded: 0,
                              truncated: false,
                              grid: { width: 100, height: 120, cells: [] },
                              page: {
                                docWidth: 1280,
                                docHeight: 1800,
                              },
                              elements: [],
                              byActor: [],
                              byProvider: [],
                            }
                      }
                      domain={domain}
                      scrollDepth={scrollDepthForPreview}
                    />
                  ) : null}
                  {scrollHeatmap && scrollHeatmap.sessions > 0 ? (
                    <ScrollHeatmapChart heatmap={scrollHeatmap} />
                  ) : null}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
