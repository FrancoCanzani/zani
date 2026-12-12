import { Tooltip, TooltipTrigger, TooltipContent } from "@components/ui/tooltip"
import { formatCount } from "@lib/utils"
import {
  changePercent,
  formatRate,
  viewsPerVisit,
  formatViewsPerVisit,
} from "../lib/metrics"
import type { SiteStats, TrafficGoalRow } from "../api"
import {
  formatDurationMs,
  metricLabels,
  type TrafficMetric,
} from "../lib/search"

type KpiMetric = TrafficMetric | "conversion_rate"

type Kpi = {
  metric: KpiMetric
  label: string
  value: string | number
  delta: number | null
  invert?: boolean
  graphable: boolean
}

function DeltaBadge({ value, invert }: { value: number; invert?: boolean }) {
  const good = invert ? value < 0 : value > 0
  const bad = invert ? value > 0 : value < 0
  return (
    <span
      className={`shrink-0 font-mono text-xs tabular-nums ${
        good
          ? "text-[#317254] dark:text-[#7ec2a5]"
          : bad
            ? "text-[#ab4646] dark:text-[#d47a7a]"
            : "text-muted-foreground"
      }`}
    >
      {value > 0 ? "↑" : value < 0 ? "↓" : ""}
      {Math.abs(value)}%
    </span>
  )
}

export function KpiCards({
  totals,
  previousTotals,
  selected,
  onSelect,
  goal,
  previousGoal,
  showDeltas = true,
  events = false,
}: {
  totals: SiteStats
  previousTotals: SiteStats
  selected: TrafficMetric
  onSelect: (metric: TrafficMetric) => void
  goal?: TrafficGoalRow
  previousGoal?: TrafficGoalRow
  showDeltas?: boolean
  events?: boolean
}) {
  const average = viewsPerVisit(totals)
  const previousAverage = viewsPerVisit(previousTotals)
  const kpis: Kpi[] = goal
    ? [
        {
          metric: "visitors",
          label: "Unique conversions",
          value: goal.uniques,
          delta: previousGoal
            ? changePercent(goal.uniques, previousGoal.uniques)
            : null,
          graphable: true,
        },
        {
          metric: "views",
          label: "Total conversions",
          value: goal.total,
          delta: previousGoal
            ? changePercent(goal.total, previousGoal.total)
            : null,
          graphable: true,
        },
        {
          metric: "conversion_rate",
          label: "Conversion rate",
          value: formatRate(goal.conversionRate),
          delta:
            previousGoal?.conversionRate == null || goal.conversionRate == null
              ? null
              : changePercent(goal.conversionRate, previousGoal.conversionRate),
          graphable: false,
        },
      ]
    : [
        {
          metric: "visitors",
          label: metricLabels.visitors,
          value: totals.visitors,
          delta: changePercent(totals.visitors, previousTotals.visitors),
          graphable: true,
        },
        {
          metric: "sessions",
          label: metricLabels.sessions,
          value: totals.sessions,
          delta: changePercent(totals.sessions, previousTotals.sessions),
          graphable: true,
        },
        {
          metric: "views",
          label: events ? "Events" : metricLabels.views,
          value: totals.views,
          delta: changePercent(totals.views, previousTotals.views),
          graphable: true,
        },
        {
          metric: "views_per_visit",
          label: events ? "Events per visit" : metricLabels.views_per_visit,
          value: formatViewsPerVisit(average),
          delta:
            average == null || previousAverage == null
              ? null
              : changePercent(average, previousAverage),
          graphable: true,
        },
        {
          metric: "bounce",
          label: metricLabels.bounce,
          value: totals.bounceRate == null ? "—" : `${totals.bounceRate}%`,
          delta:
            totals.bounceRate == null || previousTotals.bounceRate == null
              ? null
              : changePercent(totals.bounceRate, previousTotals.bounceRate),
          invert: true,
          graphable: true,
        },
        {
          metric: "duration",
          label: metricLabels.duration,
          value: formatDurationMs(totals.averageDurationMs),
          delta:
            totals.averageDurationMs == null ||
            previousTotals.averageDurationMs == null
              ? null
              : changePercent(
                  totals.averageDurationMs,
                  previousTotals.averageDurationMs
                ),
          graphable: true,
        },
      ]

  return (
    <div
      className={`grid grid-cols-2 gap-1 p-1.5 ${goal ? "sm:grid-cols-3" : "md:grid-cols-3 min-[54rem]:grid-cols-6"}`}
    >
      {kpis.map((kpi) => {
        const active = kpi.graphable && selected === kpi.metric
        const className = `flex min-w-0 flex-col rounded-lg px-2 py-1.5 text-left ${goal ? "last:col-span-full sm:last:col-auto" : ""} ${
          active
            ? "bg-card shadow-card dark:bg-accent"
            : kpi.graphable
              ? "hover:bg-secondary"
              : ""
        }`
        const display =
          typeof kpi.value === "number" ? formatCount(kpi.value) : kpi.value
        const exact = kpi.value.toLocaleString()
        const body = (
          <>
            <div className="text-sm text-muted-foreground">{kpi.label}</div>
            <div className="mt-0.5 flex w-full items-baseline gap-1.5 whitespace-nowrap">
              <span className="min-w-0 overflow-x-auto no-scrollbar font-mono text-[16px] leading-6 font-medium tracking-tight tabular-nums min-[360px]:max-md:text-[18px] min-[840px]:text-[18px]">
                {display}
              </span>
              {showDeltas && kpi.delta !== null ? (
                <DeltaBadge value={kpi.delta} invert={kpi.invert} />
              ) : null}
            </div>
          </>
        )
        const metric = kpi.metric
        if (metric === "conversion_rate") {
          return (
            <div key={metric} className={className}>
              {body}
            </div>
          )
        }
        const button = (
          <button
            key={metric}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(metric)}
            className={`${className} transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
          >
            {body}
          </button>
        )
        return display === exact ? (
          button
        ) : (
          <Tooltip key={metric} delayDuration={250}>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent sideOffset={5}>
              {exact} {kpi.label.toLowerCase()}
            </TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
