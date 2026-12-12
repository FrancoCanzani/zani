import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, startTransition, useEffect, useState } from "react"

import { siteOnlineQueryOptions, siteStatsQueryOptions } from "../api"
import { ActivityFeed } from "./activity-feed"
import { BreakdownPanel } from "./breakdown-panel"
import { DashboardChart } from "./dashboard-chart"
import { GoalsPanel } from "./goals-panel"
import { GoalsPanelSkeleton } from "./skeletons"
import { breakdownPanels } from "../lib/panels"
import { goalNarrowsToConversions, liveRange, liveTickMs } from "../lib/search"
import { useSiteSearch } from "../lib/use-site-search"

const livePanelIds = new Set(["pages", "sources", "countries"])
const livePanels = breakdownPanels.filter((panel) => livePanelIds.has(panel.id))

function PulseDot({ active }: { active: boolean }) {
  return (
    <span aria-hidden className="relative flex size-2">
      {active ? (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#6ba88b] opacity-60" />
      ) : null}
      <span
        className={`relative inline-flex size-2 rounded-full ${active ? "bg-[#6ba88b]" : "bg-tertiary-foreground"}`}
      />
    </span>
  )
}

export function LivePill({
  slug,
  siteId,
  active,
  onToggle,
}: {
  slug: string
  siteId: string
  active: boolean
  onToggle: () => void
}) {
  const { data } = useQuery(siteOnlineQueryOptions(slug, siteId))
  const online = data?.online ?? 0

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
        active
          ? "text-[#4f8b70]"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <PulseDot active={online > 0 || active} />
      <span className="font-mono tabular-nums">
        {data ? online.toLocaleString() : "–"}
      </span>
      {online === 1 ? "current visitor" : "current visitors"}
    </button>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 rounded-xl bg-panel dark:border dark:border-border px-3 py-3 dark:shadow-card">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-2xl font-medium tracking-tight tabular-nums">
        {value.toLocaleString()}
      </div>
    </div>
  )
}

export function LiveDashboard() {
  const { slug, siteId, search, filters, timeZone, patchSearch, toggleFilter } =
    useSiteSearch()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const handle = window.setInterval(() => {
      startTransition(() => setNow(Date.now()))
    }, liveTickMs)
    return () => window.clearInterval(handle)
  }, [])

  const range = { ...liveRange(now), tz: search.tz }
  const totals = useSuspenseQuery(
    siteStatsQueryOptions(slug, siteId, undefined, range, filters)
  )
  const online = useQuery(siteOnlineQueryOptions(slug, siteId))

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Humans online" value={online.data?.online ?? 0} />
        <Stat label="Visitors · 30 min" value={totals.data.visitors} />
        <Stat
          label={search.event ? "Events · 30 min" : "Pageviews · 30 min"}
          value={totals.data.views}
        />
      </div>

      <DashboardChart
        now={now}
        points={
          goalNarrowsToConversions(search)
            ? (totals.data.conversionPoints ?? [])
            : totals.data.points
        }
        previousPoints={[]}
        range={range}
        metric="visitors"
        label={
          goalNarrowsToConversions(search) ? "Unique conversions" : undefined
        }
        compare={false}
        showActorShare={!search.goal && filters.actor === "all"}
        timeZone={timeZone}
      />

      <div className="grid gap-3 pb-24 md:grid-cols-2">
        {livePanels.map((panel) => (
          <BreakdownPanel
            key={panel.id}
            panel={panel}
            slug={slug}
            siteId={siteId}
            range={range}
            filters={filters}
            search={search}
            onSelect={toggleFilter}
          />
        ))}
        <ActivityFeed
          slug={slug}
          siteId={siteId}
          range={range}
          filters={filters}
          live
          framed
          now={now}
          onSelect={toggleFilter}
        />
        <Suspense fallback={<GoalsPanelSkeleton />}>
          <GoalsPanel
            slug={slug}
            siteId={siteId}
            range={range}
            filters={filters}
            activeGoalId={
              goalNarrowsToConversions(search) ? search.goal : undefined
            }
            onSelect={(goalId) =>
              patchSearch(
                search.goal === goalId && search.goal_op !== "is_not"
                  ? { goal: undefined, goal_op: undefined }
                  : { goal: goalId, goal_op: undefined }
              )
            }
          />
        </Suspense>
      </div>
    </>
  )
}
