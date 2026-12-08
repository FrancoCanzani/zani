import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { PlayIcon } from "lucide-react"

import { Button } from "@components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/ui/select"

import {
  funnelStatsQueryOptions,
  siteFunnelsQueryOptions,
  type StatsFilters,
  type StatsRange,
} from "../api"
import { FunnelStepsSkeleton } from "./skeletons"

export function FunnelReport({
  slug,
  siteId,
  range,
  filters,
  funnelId,
  onSelect,
}: {
  slug: string
  siteId: string
  range: StatsRange
  filters: StatsFilters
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
      filters
    ),
    enabled: selected !== undefined,
  })

  if (funnels.isPending || list.length === 0 || !selected) return null

  const steps = stats.data?.steps ?? []

  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        {list.length > 1 ? (
          <Select value={selected.id} onValueChange={onSelect}>
            <SelectTrigger size="xs" aria-label="Funnel" className="w-fit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              {list.map((funnel) => (
                <SelectItem key={funnel.id} value={funnel.id}>
                  {funnel.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <h2 className="text-[15px] font-normal tracking-tight">
            {selected.name}
          </h2>
        )}
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-xs text-muted-foreground">
            Within 24 hours
          </span>
          <Button asChild size="xs" variant="ghost">
            <Link
              to="/$slug/$siteId/replay"
              params={{ slug, siteId }}
            >
              <PlayIcon data-icon="inline-start" />
              Replays
            </Link>
          </Button>
        </div>
      </div>
      {stats.isPending ? (
        <FunnelStepsSkeleton />
      ) : stats.isError ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          Could not load this funnel.
        </p>
      ) : (
        <ol className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
          {steps.map((step) => {
            const width =
              step.position === steps[0]?.position
                ? 100
                : Math.round((step.rate ?? 0) * 100)
            return (
              <li
                key={step.position}
                className="rounded-lg bg-muted px-3 py-2.5"
              >
                <div className="truncate text-xs text-muted-foreground">
                  {step.position + 1}. {step.label}
                </div>
                <div className="mt-1 font-mono text-xl font-medium tabular-nums">
                  {step.visitors.toLocaleString()}
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-[#7b9cd6]"
                    style={{ width: `${width}%` }}
                  />
                </div>
                <div className="mt-1.5 text-xs text-muted-foreground">
                  {step.position === steps[0]?.position
                    ? "Entered"
                    : `${width}% of first step${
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
