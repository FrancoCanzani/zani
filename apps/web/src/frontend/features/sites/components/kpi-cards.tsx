import { changePercent, formatRate } from "../lib/metrics"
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
  value: string
  delta: number | null
  invert?: boolean
  graphable: boolean
}

function DeltaBadge({ value, invert }: { value: number; invert?: boolean }) {
  const good = invert ? value < 0 : value > 0
  const bad = invert ? value > 0 : value < 0
  return (
    <span
      className={`font-mono text-[12px] tabular-nums ${
        good
          ? "text-[#4f8b70] dark:text-[#7ec2a5]"
          : bad
            ? "text-[#b86262] dark:text-[#d47a7a]"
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
  const kpis: Kpi[] = goal
    ? [
        {
          metric: "visitors",
          label: "Unique conversions",
          value: goal.uniques.toLocaleString(),
          delta: previousGoal
            ? changePercent(goal.uniques, previousGoal.uniques)
            : null,
          graphable: true,
        },
        {
          metric: "views",
          label: "Total conversions",
          value: goal.total.toLocaleString(),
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
          value: totals.visitors.toLocaleString(),
          delta: changePercent(totals.visitors, previousTotals.visitors),
          graphable: true,
        },
        {
          metric: "sessions",
          label: metricLabels.sessions,
          value: totals.sessions.toLocaleString(),
          delta: changePercent(totals.sessions, previousTotals.sessions),
          graphable: true,
        },
        {
          metric: "views",
          label: events ? "Events" : metricLabels.views,
          value: totals.views.toLocaleString(),
          delta: changePercent(totals.views, previousTotals.views),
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
    <div className="flex flex-wrap gap-1 p-1.5">
      {kpis.map((kpi) => {
        const active = kpi.graphable && selected === kpi.metric
        const className = `min-w-[6.5rem] flex-1 rounded-lg px-2.5 py-1.5 text-left ${
          active ? "bg-muted" : kpi.graphable ? "hover:bg-secondary" : ""
        }`
        const body = (
          <>
            <div className="text-[11px] text-muted-foreground">{kpi.label}</div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-mono text-xl font-medium tracking-tight tabular-nums">
                {kpi.value}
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
        return (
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
      })}
    </div>
  )
}
