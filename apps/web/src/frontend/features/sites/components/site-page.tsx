import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { siteStatsQueryOptions } from "../api"
import { breakdownPanels } from "../lib/panels"
import {
  chartMetricFromTraffic,
  compareModeLabels,
  comparisonRangeFromSearch,
  goalNarrowsToConversions,
  trafficMetricFromSearch,
} from "../lib/search"
import { useSiteSearch } from "../lib/use-site-search"
import { BreakdownPanel } from "./breakdown-panel"
import { DashboardChart } from "./dashboard-chart"
import { FunnelReport } from "./funnel-report"
import { GoalsPanel } from "./goals-panel"
import { KpiCards } from "./kpi-cards"
import { LiveDashboard } from "./live-dashboard"
import {
  GoalsPanelSkeleton,
  HeroStatsSkeleton,
  LiveDashboardSkeleton,
} from "./skeletons"

export function SitePage() {
  const { search } = useSiteSearch()
  if (!search.live) return <Dashboard />
  return (
    <Suspense fallback={<LiveDashboardSkeleton />}>
      <LiveDashboard />
    </Suspense>
  )
}

function HeroStats() {
  const { slug, siteId, search, range, filters, timeZone, patchSearch } =
    useSiteSearch()
  const comparison = comparisonRangeFromSearch(search, range)
  const previousRange = comparison ? { ...comparison, tz: range.tz } : undefined
  const previous = useQuery({
    ...siteStatsQueryOptions(
      slug,
      siteId,
      undefined,
      previousRange ?? range,
      filters
    ),
    enabled: Boolean(previousRange),
  })
  const { data: totals, dataUpdatedAt } = useSuspenseQuery(
    siteStatsQueryOptions(slug, siteId, undefined, range, filters)
  )
  const previousTotals = previousRange ? previous.data : undefined
  const rawMetric = trafficMetricFromSearch(search.metric)
  const conversionGoal = goalNarrowsToConversions(search)
    ? search.goal
    : undefined
  const goal = totals.goals?.find((row) => row.id === conversionGoal)
  const previousGoal = previousTotals?.goals?.find(
    (row) => row.id === conversionGoal
  )
  const metric = goal
    ? rawMetric === "views"
      ? "views"
      : "visitors"
    : rawMetric === "views_per_visit"
      ? "visitors"
      : rawMetric
  const chartMetric = chartMetricFromTraffic(metric)
  const compareEnabled = Boolean(previousTotals)
  const chartLabel = goal
    ? chartMetric === "views"
      ? "Total conversions"
      : "Unique conversions"
    : search.event && chartMetric === "views"
      ? "Events"
      : undefined

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <KpiCards
        totals={totals}
        events={Boolean(search.event)}
        previousTotals={previousTotals ?? totals}
        showDeltas={compareEnabled}
        selected={metric}
        goal={goal}
        previousGoal={previousGoal}
        onSelect={(next) => patchSearch({ metric: next })}
      />
      <div className="px-3 pt-1 pb-3 sm:px-4">
        {previousRange && previous.isError ? (
          <p
            role="status"
            className="text-center text-xs text-muted-foreground"
          >
            Could not load the comparison period.
          </p>
        ) : null}
        <DashboardChart
          now={dataUpdatedAt}
          points={goal ? (totals.conversionPoints ?? []) : totals.points}
          previousPoints={
            goal
              ? (previousTotals?.conversionPoints ?? [])
              : (previousTotals?.points ?? [])
          }
          range={range}
          previousRange={previousRange}
          metric={chartMetric}
          label={chartLabel}
          compare={compareEnabled}
          compareLabel={compareModeLabels[search.compare]}
          timeZone={timeZone}
          actor={filters.actor}
          showActorShare={!goal && filters.actor === "all"}
          framed={false}
        />
      </div>
    </section>
  )
}

function Dashboard() {
  const { slug, siteId, search, range, filters, patchSearch, toggleFilter } =
    useSiteSearch()
  const conversionGoal = goalNarrowsToConversions(search)
    ? search.goal
    : undefined

  return (
    <>
      <Suspense fallback={<HeroStatsSkeleton />}>
        <HeroStats />
      </Suspense>

      <div className="grid gap-3 pb-24 md:grid-cols-2">
        {breakdownPanels.map((panel) => (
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
        <Suspense fallback={<GoalsPanelSkeleton />}>
          <GoalsPanel
            slug={slug}
            siteId={siteId}
            range={range}
            filters={filters}
            activeGoalId={conversionGoal}
            onSelect={(goalId) =>
              patchSearch(
                conversionGoal === goalId
                  ? { goal: undefined, goal_op: undefined }
                  : { goal: goalId, goal_op: undefined }
              )
            }
          />
        </Suspense>
        <FunnelReport
          slug={slug}
          siteId={siteId}
          range={range}
          filters={filters}
          funnelId={search.funnel}
          onSelect={(id) => patchSearch({ funnel: id })}
        />
      </div>
    </>
  )
}
