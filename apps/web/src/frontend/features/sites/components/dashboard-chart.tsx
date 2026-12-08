import { useMemo, useState } from "react"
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

import type { StatsPoint, StatsRange } from "../api"
import {
  dayMs,
  formatDurationMs,
  hourMs,
  metricLabels,
  zonedOffsetMs,
  type Grain,
  type ChartTrafficMetric,
} from "../lib/search"

const trafficAccent = "#3B82F6"

const actorSeries = [
  { key: "actorHuman", label: "Human", color: "#3B82F6", opacity: 0.14 },
  { key: "actorAgent", label: "Agent", color: "#10B981", opacity: 0.65 },
  { key: "actorCrawler", label: "Crawler", color: "#F59E0B", opacity: 0.65 },
  { key: "actorBot", label: "Bot", color: "#71717A", opacity: 0.5 },
] as const

function bucketSize(grain: Grain) {
  switch (grain) {
    case "minute":
      return 60_000
    case "hour":
      return hourMs
    case "day":
      return dayMs
    case "week":
      return 7 * dayMs
    default: {
      const exhaustive: never = grain
      return exhaustive
    }
  }
}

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

function pointValue(point: StatsPoint, metric: ChartTrafficMetric) {
  switch (metric) {
    case "visitors":
      return point.visitors
    case "sessions":
      return point.sessions
    case "views":
      return point.views
    case "bounce":
      return point.bounceRate ?? 0
    case "duration":
      return point.durationMs ?? 0
    default: {
      const exhaustive: never = metric
      return exhaustive
    }
  }
}

function formatShare(count: number, total: number) {
  if (total <= 0 || count <= 0) return "0%"
  const pct = Math.min(100, (count / total) * 100)
  if (pct >= 0.1) return `${Math.round(pct * 10) / 10}%`
  if (pct >= 0.01) return `${Math.round(pct * 100) / 100}%`
  return "<0.01%"
}

function formatChartValue(metric: ChartTrafficMetric, value: number) {
  if (metric === "bounce") return `${value}%`
  if (metric === "duration") return formatDurationMs(value)
  return value.toLocaleString()
}

function formatAxisValue(metric: ChartTrafficMetric, value: number) {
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
  showActorShare = true,
}: {
  points: StatsPoint[]
  previousPoints: StatsPoint[]
  range: StatsRange
  previousRange?: StatsRange
  metric: ChartTrafficMetric
  compare: boolean
  compareLabel?: string
  timeZone: string
  framed?: boolean
  label?: string
  actor?: string
  showActorShare?: boolean
}) {
  const grain = range.grain
  const [now] = useState(() => Date.now())
  const rows = useMemo<ChartRow[]>(() => {
    const size = bucketSize(grain)
    const offset = zonedOffsetMs(now, timeZone)
    const bucketOf = (ms: number, step = size) =>
      Math.floor((ms + offset) / step) * step - offset
    const startMs = Date.parse(range.start)
    const endMs = Date.parse(range.end)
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
    const prevSize = bucketSize(previousRange?.grain ?? grain)
    const prevStartMs = previousRange
      ? Date.parse(previousRange.start)
      : startMs - (endMs - startMs)
    const prevEndMs = previousRange ? Date.parse(previousRange.end) : startMs
    const firstPrevious = bucketOf(prevStartMs, prevSize)
    const result: ChartRow[] = []
    for (
      let bucket = bucketOf(startMs), index = 0;
      bucket < endMs;
      bucket += size, index += 1
    ) {
      const prevBucket = firstPrevious + index * prevSize
      const point = pointByBucket.get(bucket)
      const future = bucket > now
      result.push({
        bucket,
        value: future ? null : point ? pointValue(point, metric) : 0,
        previous: compare
          ? prevBucket < prevEndMs
            ? (previousByBucket.get(prevBucket) ?? 0)
            : null
          : null,
        actorTotal: point?.actorTotal ?? 0,
        actorHuman: future ? null : (point?.actorHuman ?? 0),
        actorAgent: future ? null : (point?.actorAgent ?? 0),
        actorCrawler: future ? null : (point?.actorCrawler ?? 0),
        actorBot: future ? null : (point?.actorBot ?? 0),
        partial: bucket + size > now,
      })
    }
    return result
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
    actorTotals.sum > 0
  const seriesLabel = label ?? metricLabels[metric]

  const chartConfig = {
    value: { label: seriesLabel, color: trafficAccent },
    actorHuman: { label: "Human", color: "#3B82F6" },
    actorAgent: { label: "Agent", color: "#10B981" },
    actorCrawler: { label: "Crawler", color: "#F59E0B" },
    actorBot: { label: "Bot", color: "#71717A" },
    previous: {
      label: `Previous ${seriesLabel.toLowerCase()}`,
      color: "var(--chart-2)",
    },
  } satisfies ChartConfig

  const tickCount = Math.min(7, Math.max(2, rows.length))
  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const rowIndex = Math.round((index / (tickCount - 1)) * (rows.length - 1))
    return rows[rowIndex]?.bucket ?? 0
  })

  const showLegend = showActorBars || compare

  const chart = (
    <>
      {showLegend ? (
        <div className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="h-0.5 w-3 rounded-full"
              style={{ backgroundColor: trafficAccent, opacity: 0.55 }}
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
                      opacity: item.key === "actorHuman" ? 0.35 : 0.75,
                    }}
                  />
                  {item.label}
                </span>
              ))
            : null}
          {compare ? (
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
        className="aspect-auto h-72 w-full [&_.recharts-cartesian-axis-tick_text]:font-mono"
        initialDimension={{ width: 960, height: 288 }}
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
                stopOpacity={0.22}
              />
              <stop
                offset="55%"
                stopColor="var(--color-value)"
                stopOpacity={0.06}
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
            strokeOpacity={0.7}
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
            allowDecimals={metric === "bounce"}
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
                <div className="min-w-44 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md">
                  <p className="mb-1.5 font-medium text-foreground">
                    {formatBucket(row.bucket, grain, timeZone)}
                    {row.partial ? (
                      <span className="ml-1 font-normal text-muted-foreground">
                        (so far)
                      </span>
                    ) : null}
                  </p>
                  <dl className="space-y-1 font-mono tabular-nums">
                    <TooltipRow
                      label={seriesLabel}
                      value={formatChartValue(metric, row.value ?? 0)}
                    />
                    {compare && row.previous !== null ? (
                      <TooltipRow
                        label="Previous"
                        value={formatChartValue(metric, row.previous)}
                        muted
                      />
                    ) : null}
                  </dl>
                  {actorRows.length > 0 ? (
                    <dl className="mt-1.5 space-y-1 border-t border-border/60 pt-1.5 font-mono tabular-nums">
                      {actorRows.map((item) => (
                        <div
                          key={item.label}
                          className="flex items-center justify-between gap-4"
                        >
                          <dt className="flex items-center gap-1.5 font-sans text-muted-foreground">
                            <span
                              aria-hidden
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            {item.label}
                          </dt>
                          <dd className="flex items-center gap-2 text-muted-foreground">
                            <span>{item.count.toLocaleString()}</span>
                            <span className="w-10 text-right text-muted-foreground/75">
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
          {compare ? (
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
              strokeOpacity={0.55}
              strokeWidth={1.25}
              dot={false}
              activeDot={{
                r: 3,
                strokeWidth: 1.5,
                stroke: "var(--color-value)",
                fill: "var(--background)",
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
                fill: "var(--background)",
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
    <section className="rounded-2xl border border-border bg-card p-4 shadow-card">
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
      <dt className="font-sans text-muted-foreground">{label}</dt>
      <dd className={muted ? "text-muted-foreground" : "text-foreground"}>
        {value}
      </dd>
    </div>
  )
}
