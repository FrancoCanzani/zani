import { useMemo } from "react"
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@components/ui/chart"

import { formatCount } from "@lib/utils"

import { formatShare, viewsPerVisit, formatViewsPerVisit } from "../lib/metrics"
import { bucketStarts } from "../../../../backend/lib/calendar"
import type { StatsPoint, StatsRange } from "../api"
import {
  formatDurationMs,
  metricLabels,
  type Grain,
  type TrafficMetric,
} from "../lib/search"

const trafficAccent = "#7b9cd6"

const actorSeries = [
  { key: "actorHuman", label: "Human", color: "#7b9cd6", opacity: 0.36 },
  { key: "actorAgent", label: "Agent", color: "#72b89a", opacity: 0.8 },
  { key: "actorCrawler", label: "Crawler", color: "#deb06c", opacity: 0.8 },
  { key: "actorBot", label: "Bot", color: "#a4a6b0", opacity: 0.72 },
] as const

function formatTick(ms: number, grain: Grain, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    ...(grain === "minute"
      ? { hour: "numeric", minute: "2-digit" }
      : grain === "hour"
        ? { hour: "numeric" }
        : { month: "short", day: "numeric" }),
  }).format(ms)
}

function formatBucket(ms: number, grain: Grain, timeZone: string) {
  const format = (value: number, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(undefined, { timeZone, ...options }).format(value)
  switch (grain) {
    case "minute":
      return format(ms, { hour: "numeric", minute: "2-digit" })
    case "hour":
      return format(ms, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        timeZoneName: "shortOffset",
      })
    case "day":
      return format(ms, { weekday: "short", month: "short", day: "numeric" })
    case "week":
      return `Week of ${format(ms, { month: "short", day: "numeric", year: "numeric" })}`
    default: {
      const exhaustive: never = grain
      return exhaustive
    }
  }
}

type ChartRow = {
  bucket: number
  value: number | null
  previous: number | null
  actorTotal: number
  actorHuman: number | null
  actorAgent: number | null
  actorCrawler: number | null
  actorBot: number | null
  partial: boolean
}

function pointValue(point: StatsPoint, metric: TrafficMetric) {
  switch (metric) {
    case "visitors":
      return point.visitors
    case "sessions":
      return point.sessions
    case "views":
      return point.views
    case "views_per_visit":
      return viewsPerVisit(point)
    case "bounce":
      return point.bounceRate ?? null
    case "duration":
      return point.durationMs ?? null
    default: {
      const exhaustive: never = metric
      return exhaustive
    }
  }
}

function formatChartValue(metric: TrafficMetric, value: number) {
  if (metric === "views_per_visit") return formatViewsPerVisit(value)
  if (metric === "bounce") return `${value}%`
  if (metric === "duration") return formatDurationMs(value)
  return value.toLocaleString()
}

function formatAxisValue(metric: TrafficMetric, value: number) {
  if (metric === "views_per_visit") return formatViewsPerVisit(value)
  if (metric === "bounce") return `${Math.round(value)}%`
  if (metric === "duration") return formatDurationMs(value)
  return formatCount(value)
}

export function DashboardChart({
  points,
  previousPoints,
  range,
  previousRange,
  metric,
  compare,
  compareLabel = "Previous period",
  timeZone,
  framed = true,
  label,
  actor,
  now,
  showActorShare = true,
}: {
  points: StatsPoint[]
  previousPoints: StatsPoint[]
  range: StatsRange
  previousRange?: StatsRange
  metric: TrafficMetric
  compare: boolean
  compareLabel?: string
  timeZone: string
  framed?: boolean
  label?: string
  actor?: string
  now: number
  showActorShare?: boolean
}) {
  const grain = range.grain
  const { rows, aligned } = useMemo(() => {
    const startMs = Date.parse(range.start)
    const endMs = Date.parse(range.end)
    const starts = bucketStarts(startMs, endMs, grain, timeZone)
    const pointByBucket = new Map(
      points
        .filter((point) => point.bucket !== null)
        .map((point) => [point.bucket as number, point])
    )
    const previousByBucket = new Map(
      previousPoints
        .filter((point) => point.bucket !== null)
        .map((point) => [point.bucket as number, pointValue(point, metric)])
    )
    const previousStarts = previousRange
      ? bucketStarts(
          Date.parse(previousRange.start),
          Date.parse(previousRange.end),
          previousRange.grain,
          timeZone
        )
      : []
    const empty =
      metric === "bounce" ||
      metric === "duration" ||
      metric === "views_per_visit"
        ? null
        : 0
    const result: ChartRow[] = []
    for (const [index, bucket] of starts.entries()) {
      const prevBucket = previousStarts[index]
      const point = pointByBucket.get(bucket)
      const future = bucket > now
      result.push({
        bucket,
        value: future ? null : point ? pointValue(point, metric) : empty,
        previous: compare
          ? prevBucket !== undefined
            ? (previousByBucket.get(prevBucket) ?? empty)
            : null
          : null,
        actorTotal: point?.actorTotal ?? 0,
        actorHuman: future ? null : (point?.actorHuman ?? 0),
        actorAgent: future ? null : (point?.actorAgent ?? 0),
        actorCrawler: future ? null : (point?.actorCrawler ?? 0),
        actorBot: future ? null : (point?.actorBot ?? 0),
        partial: (starts[index + 1] ?? endMs) > now,
      })
    }
    return {
      rows: result,
      aligned:
        previousRange?.grain === grain &&
        previousStarts.length === starts.length,
    }
  }, [
    points,
    previousPoints,
    range.start,
    range.end,
    previousRange,
    grain,
    metric,
    compare,
    timeZone,
    now,
  ])

  const actorTotals = useMemo(() => {
    const totals = {
      actorHuman: 0,
      actorAgent: 0,
      actorCrawler: 0,
      actorBot: 0,
    }
    for (const row of rows) {
      totals.actorHuman += row.actorHuman ?? 0
      totals.actorAgent += row.actorAgent ?? 0
      totals.actorCrawler += row.actorCrawler ?? 0
      totals.actorBot += row.actorBot ?? 0
    }
    const sum =
      totals.actorHuman +
      totals.actorAgent +
      totals.actorCrawler +
      totals.actorBot
    return { ...totals, sum }
  }, [rows])

  const visibleActors = actorSeries
    .filter((item) => actorTotals[item.key] > 0)
    .sort((a, b) => actorTotals[a.key] - actorTotals[b.key])
  const showActorBars =
    metric === "visitors" &&
    showActorShare &&
    (actor === undefined || actor === "all") &&
    actorTotals.sum > 0 &&
    rows.every(
      (row) =>
        row.value === null ||
        row.value ===
          (row.actorHuman ?? 0) +
            (row.actorAgent ?? 0) +
            (row.actorCrawler ?? 0) +
            (row.actorBot ?? 0)
    )
  const seriesLabel = label ?? metricLabels[metric]

  const chartConfig = {
    value: { label: seriesLabel, color: trafficAccent },
    actorHuman: { label: "Human", color: "#7b9cd6" },
    actorAgent: { label: "Agent", color: "#72b89a" },
    actorCrawler: { label: "Crawler", color: "#deb06c" },
    actorBot: { label: "Bot", color: "#a4a6b0" },
    previous: {
      label: `Previous ${seriesLabel.toLowerCase()}`,
      color: "#b4b6c0",
    },
  } satisfies ChartConfig

  const tickCount = Math.min(7, Math.max(2, rows.length))
  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const rowIndex = Math.round((index / (tickCount - 1)) * (rows.length - 1))
    return rows[rowIndex]?.bucket ?? 0
  })

  const showComparison = compare && aligned
  const showLegend = showActorBars || showComparison

  const chart = (
    <>
      {compare && !aligned ? (
        <p className="mb-2 text-center text-xs text-muted-foreground">
          Only totals are compared because the periods use different chart
          intervals.
        </p>
      ) : null}
      {showLegend ? (
        <div className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="h-0.5 w-3 rounded-full"
              style={{ backgroundColor: trafficAccent }}
            />
            {seriesLabel}
          </span>
          {showActorBars
            ? visibleActors.map((item) => (
                <span key={item.key} className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="size-2 rounded-[2px]"
                    style={{
                      backgroundColor: item.color,
                      opacity: item.key === "actorHuman" ? 0.6 : 0.9,
                    }}
                  />
                  {item.label}
                </span>
              ))
            : null}
          {showComparison ? (
            <span className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-0 w-3 border-t border-dashed border-muted-foreground"
              />
              {compareLabel}
            </span>
          ) : null}
        </div>
      ) : null}
      <ChartContainer
        config={chartConfig}
        className="aspect-auto h-60 w-full [&_.recharts-yAxis_.recharts-cartesian-axis-tick_text]:font-mono"
        initialDimension={{ width: 960, height: 240 }}
      >
        <ComposedChart
          data={rows}
          margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id="trafficFill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--color-value)"
                stopOpacity={0.2}
              />
              <stop
                offset="55%"
                stopColor="var(--color-value)"
                stopOpacity={0.05}
              />
              <stop
                offset="100%"
                stopColor="var(--color-value)"
                stopOpacity={0}
              />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="bucket"
            ticks={ticks}
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            interval="preserveStartEnd"
            tickFormatter={(value) =>
              formatTick(Number(value), grain, timeZone)
            }
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            width="auto"
            allowDecimals={metric === "bounce" || metric === "views_per_visit"}
            tickFormatter={(value) => formatAxisValue(metric, Number(value))}
          />
          <ChartTooltip
            cursor={
              showActorBars
                ? { fill: "var(--muted)", fillOpacity: 0.4 }
                : { stroke: "var(--border)", strokeWidth: 1 }
            }
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as ChartRow | undefined
              if (!active || !row) return null
              const bucketActorSum =
                (row.actorHuman ?? 0) +
                (row.actorAgent ?? 0) +
                (row.actorCrawler ?? 0) +
                (row.actorBot ?? 0)
              const actorRows =
                showActorBars && bucketActorSum > 0
                  ? actorSeries
                      .map((item) => ({
                        label: item.label,
                        color: item.color,
                        count: row[item.key] ?? 0,
                      }))
                      .filter((item) => item.count > 0)
                  : []
              return (
                <div className="min-w-44 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-sm">
                  <p className="mb-1.5 font-medium text-foreground">
                    {formatBucket(row.bucket, grain, timeZone)}
                    {row.partial ? (
                      <span className="ml-1 font-normal text-muted-foreground">
                        (so far)
                      </span>
                    ) : null}
                  </p>
                  <dl className="space-y-1">
                    <TooltipRow
                      label={seriesLabel}
                      value={
                        row.value === null
                          ? "—"
                          : formatChartValue(metric, row.value)
                      }
                    />
                    {showComparison && row.previous !== null ? (
                      <TooltipRow
                        label={compareLabel}
                        value={formatChartValue(metric, row.previous)}
                        muted
                      />
                    ) : null}
                  </dl>
                  {actorRows.length > 0 ? (
                    <dl className="mt-1.5 space-y-1 border-t border-border pt-1.5">
                      {actorRows.map((item) => (
                        <div
                          key={item.label}
                          className="flex items-center justify-between gap-4"
                        >
                          <dt className="flex items-center gap-1.5 text-muted-foreground">
                            <span
                              aria-hidden
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            {item.label}
                          </dt>
                          <dd className="flex items-center gap-2 font-mono text-muted-foreground tabular-nums">
                            <span>{item.count.toLocaleString()}</span>
                            <span className="w-10 text-right text-tertiary-foreground">
                              {formatShare(item.count, bucketActorSum)}
                            </span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </div>
              )
            }}
          />
          {showActorBars
            ? visibleActors.map((item, index) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  stackId="actors"
                  fill={item.color}
                  fillOpacity={item.opacity}
                  radius={
                    index === visibleActors.length - 1
                      ? [3, 3, 0, 0]
                      : [0, 0, 0, 0]
                  }
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              ))
            : null}
          {showComparison ? (
            <Line
              dataKey="previous"
              type="monotone"
              stroke="var(--color-previous)"
              strokeWidth={1.25}
              strokeDasharray="4 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
          ) : null}
          {showActorBars ? (
            <Line
              dataKey="value"
              type="monotone"
              stroke="var(--color-value)"
              strokeOpacity={0.85}
              strokeWidth={1.25}
              dot={false}
              activeDot={{
                r: 3,
                strokeWidth: 1.5,
                stroke: "var(--color-value)",
                fill: "var(--card)",
              }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ) : (
            <Area
              dataKey="value"
              type="monotone"
              stroke="var(--color-value)"
              strokeWidth={1.25}
              fill="url(#trafficFill)"
              dot={false}
              activeDot={{
                r: 3,
                strokeWidth: 1.5,
                stroke: "var(--color-value)",
                fill: "var(--card)",
              }}
              connectNulls={false}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ChartContainer>
    </>
  )

  if (!framed) return chart
  return (
    <section className="rounded-xl bg-panel dark:border dark:border-border p-4 dark:shadow-card">
      {chart}
    </section>
  )
}

function TooltipRow({
  label,
  value,
  muted,
}: {
  label: string
  value: string
  muted?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={`font-mono tabular-nums ${
          muted ? "text-muted-foreground" : "text-foreground"
        }`}
      >
        {value}
      </dd>
    </div>
  )
}
