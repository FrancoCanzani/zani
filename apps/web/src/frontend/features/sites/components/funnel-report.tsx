import { useQuery } from "@tanstack/react-query"

import { Skeleton } from "@components/ui/skeleton"

import {
  funnelStatsQueryOptions,
  siteFunnelsQueryOptions,
  type StatsFilters,
  type StatsRange,
} from "../api"

export function FunnelReport({
  slug,
  siteId,
  range,
  filters,
  includeBots,
  funnelId,
  onSelect,
}: {
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
  includeBots: boolean
  funnelId: string | undefined
  onSelect: (funnelId: string) => void
}) {
  const funnels = useQuery(siteFunnelsQueryOptions(slug, siteId))
  const list = funnels.data?.funnels ?? []
  const selected =
    list.find((funnel) => funnel.id === funnelId) ?? list[0]
  const stats = useQuery({
    ...funnelStatsQueryOptions(
      slug,
      siteId,
      selected?.id ?? "",
      range,
      filters,
      includeBots
    ),
    enabled: selected !== undefined,
  })

  if (funnels.isPending || list.length === 0 || !selected) return null

  const steps = stats.data?.steps ?? []

  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-border/70 bg-card p-4 md:col-span-2">
      <div className="flex items-center justify-between gap-3">
        {list.length > 1 ? (
          <select
            aria-label="Funnel"
            className="h-8 max-w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={selected.id}
            onChange={(event) => onSelect(event.target.value)}
          >
            {list.map((funnel) => (
              <option key={funnel.id} value={funnel.id}>
                {funnel.name}
              </option>
            ))}
          </select>
        ) : (
          <h2 className="text-[15px] font-medium tracking-tight">
            {selected.name}
          </h2>
        )}
        <span className="shrink-0 text-xs text-muted-foreground">
          Within 24 hours
        </span>
      </div>
      {stats.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : stats.isError ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          Could not load this funnel.
        </p>
      ) : (
        <ol className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
          {steps.map((step) => {
            const width =
              step.position === steps[0]?.position
                ? 100
                : Math.round((step.rate ?? 0) * 100)
            return (
              <li
                key={step.position}
                className="rounded-lg bg-muted/50 px-3 py-2.5"
              >
                <div className="truncate text-xs text-muted-foreground">
                  {step.position + 1}. {step.label}
                </div>
                <div className="mt-1 text-xl font-medium tabular-nums">
                  {step.visitors.toLocaleString()}
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-foreground/80"
                    style={{ width: `${width}%` }}
                  />
                </div>
                <div className="mt-1.5 text-xs text-muted-foreground">
                  {step.position === steps[0]?.position
                    ? "Entered"
                    : `${width}% of the first step${
                        step.dropoff > 0
                          ? ` · ${step.dropoff.toLocaleString()} dropped`
                          : ""
                      }`}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {stats.data?.truncated ? (
        <p className="text-xs text-muted-foreground">
          Showing the first 20,000 matching events.
        </p>
      ) : null}
    </section>
  )
}
