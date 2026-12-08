import { z } from "zod"

export const rangePresets = [
  "1d",
  "yesterday",
  "7d",
  "30d",
  "90d",
  "12m",
  "custom",
] as const
export const metrics = [
  "visitors",
  "sessions",
  "views",
  "bounce",
  "views_per_visit",
  "duration",
  "signups",
] as const
export const attributionDimensions = [
  "source",
  "medium",
  "campaign",
  "landing",
] as const
export const touches = ["first", "last"] as const
export const actorFilterValues = [
  "all",
  "human",
  "agent",
  "crawler",
  "bot",
  "unknown",
] as const

export const filterKeys = [
  "actor",
  "actor_provider",
  "actor_purpose",
  "http_status",
  "source",
  "path",
  "referrer",
  "referrer_path",
  "country",
  "city",
  "browser",
  "device",
  "os",
  "screen",
  "event",
  "prop",
  "prop_value",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const

export const filterOperators = [
  "is",
  "is_not",
  "contains",
  "not_contains",
] as const

export const compareModes = ["off", "previous", "yoy", "custom"] as const

export const multiValueSeparator = "\n"

export type RangePreset = (typeof rangePresets)[number]
export type Metric = (typeof metrics)[number]
export type FilterKey = (typeof filterKeys)[number]
export type FilterOperator = (typeof filterOperators)[number]
export type CompareMode = (typeof compareModes)[number]
export type ActorFilterValue = (typeof actorFilterValues)[number]
export type AttributionDimension = (typeof attributionDimensions)[number]
export type Touch = (typeof touches)[number]
export type Grain = "minute" | "hour" | "day" | "week"
export type OperatorFilterKey = Exclude<FilterKey, "actor">

const filterOperatorFields = {
  actor_provider_op: z.enum(filterOperators).optional(),
  actor_purpose_op: z.enum(filterOperators).optional(),
  http_status_op: z.enum(filterOperators).optional(),
  source_op: z.enum(filterOperators).optional(),
  path_op: z.enum(filterOperators).optional(),
  referrer_op: z.enum(filterOperators).optional(),
  referrer_path_op: z.enum(filterOperators).optional(),
  country_op: z.enum(filterOperators).optional(),
  city_op: z.enum(filterOperators).optional(),
  browser_op: z.enum(filterOperators).optional(),
  device_op: z.enum(filterOperators).optional(),
  os_op: z.enum(filterOperators).optional(),
  screen_op: z.enum(filterOperators).optional(),
  event_op: z.enum(filterOperators).optional(),
  prop_op: z.enum(filterOperators).optional(),
  prop_value_op: z.enum(filterOperators).optional(),
  utm_source_op: z.enum(filterOperators).optional(),
  utm_medium_op: z.enum(filterOperators).optional(),
  utm_campaign_op: z.enum(filterOperators).optional(),
  utm_content_op: z.enum(filterOperators).optional(),
  utm_term_op: z.enum(filterOperators).optional(),
} as const

function parseCompareMode(value: unknown): CompareMode {
  if (value === true || value === "true" || value === "previous") {
    return "previous"
  }
  if (value === "yoy" || value === "custom") return value
  return "off"
}

export const siteSearchSchema = z.object({
  range: z.enum(rangePresets).default("30d"),
  metric: z.enum(metrics).default("visitors"),
  by: z.enum(attributionDimensions).default("source"),
  touch: z.enum(touches).default("first"),
  from: z.string().optional(),
  to: z.string().optional(),
  tz: z.string().default("UTC"),
  compare: z
    .union([
      z.enum(compareModes),
      z.literal("true"),
      z.literal("false"),
      z.boolean(),
    ])
    .optional()
    .transform(parseCompareMode),
  compareFrom: z.string().optional(),
  compareTo: z.string().optional(),
  live: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((value) => value === true || value === "true"),
  goal: z.string().optional(),
  goal_op: z.enum(["is", "is_not"]).optional(),
  funnel: z.string().optional(),
  actor: z.enum(actorFilterValues).optional(),
  actor_provider: z.string().optional(),
  actor_purpose: z.string().optional(),
  http_status: z.string().optional(),
  source: z.string().optional(),
  path: z.string().optional(),
  referrer: z.string().optional(),
  referrer_path: z.string().optional(),
  country: z.string().optional(),
  city: z.string().optional(),
  browser: z.string().optional(),
  device: z.string().optional(),
  os: z.string().optional(),
  screen: z.string().optional(),
  event: z.string().optional(),
  prop: z.string().optional(),
  prop_value: z.string().optional(),
  utm_source: z.string().optional(),
  utm_medium: z.string().optional(),
  utm_campaign: z.string().optional(),
  utm_content: z.string().optional(),
  utm_term: z.string().optional(),
  ...filterOperatorFields,
})

export type SiteSearch = z.infer<typeof siteSearchSchema>

export const siteSearchDefaults = {
  range: "30d",
  metric: "visitors",
  by: "source",
  touch: "first",
  tz: "UTC",
  compare: "off",
  live: false,
} satisfies Partial<SiteSearch>

export type StatsSearch = Pick<
  SiteSearch,
  | "range"
  | "from"
  | "to"
  | "tz"
  | "goal"
  | "goal_op"
  | FilterKey
  | `${OperatorFilterKey}_op`
>

export function statsSearch(search: SiteSearch): StatsSearch {
  const { range, from, to, tz } = search
  return { range, from, to, tz, ...filtersFromSearch(search) }
}

export const hourMs = 60 * 60 * 1000
export const dayMs = 24 * hourMs

export function zonedParts(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms))
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? NaN)
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  }
}

export function zonedOffsetMs(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
    hour: "2-digit",
  }).formatToParts(new Date(ms))
  const raw = parts.find((part) => part.type === "timeZoneName")?.value
  if (!raw || raw === "GMT" || raw === "UTC") return 0
  const match = raw.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/)
  if (!match) return 0
  const sign = match[1] === "-" ? -1 : 1
  const hours = Number(match[2] ?? 0)
  const minutes = Number(match[3] ?? 0)
  return sign * (hours * hourMs + minutes * 60_000)
}

function zonedDateUtcMs(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second)
  return utcGuess - zonedOffsetMs(utcGuess, timeZone)
}

function grainFor(durationMs: number): Grain {
  if (durationMs <= dayMs) return "hour"
  if (durationMs <= 92 * dayMs) return "day"
  return "week"
}

const presetDays: Record<
  Exclude<RangePreset, "custom" | "yesterday">,
  number
> = {
  "1d": 1,
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "12m": 365,
}

export function rangeFromSearch(search: StatsSearch): {
  start: string
  end: string
  grain: Grain
} {
  const timeZone = search.tz || "UTC"
  if (search.range === "custom" && search.from && search.to) {
    const from = parseDateInput(search.from)
    const to = parseDateInput(search.to)
    if (from && to) {
      const startMs = zonedDateUtcMs(
        timeZone,
        from.year,
        from.month,
        from.day,
        from.hour,
        from.minute,
        0
      )
      const endMs = to.hasTime
        ? zonedDateUtcMs(
            timeZone,
            to.year,
            to.month,
            to.day,
            to.hour,
            to.minute,
            0
          ) + 60_000
        : zonedDateUtcMs(timeZone, to.year, to.month, to.day, 0, 0, 0) + dayMs
      return {
        start: new Date(startMs).toISOString(),
        end: new Date(endMs).toISOString(),
        grain: grainFor(endMs - startMs),
      }
    }
  }

  const now = Date.now()
  const parts = zonedParts(now, timeZone)
  if (search.range === "yesterday") {
    const endMs = zonedDateUtcMs(
      timeZone,
      parts.year,
      parts.month,
      parts.day,
      0,
      0,
      0
    )
    const startMs = endMs - dayMs
    return {
      start: new Date(startMs).toISOString(),
      end: new Date(endMs).toISOString(),
      grain: grainFor(dayMs),
    }
  }

  const endMs =
    search.range === "1d"
      ? zonedDateUtcMs(
          timeZone,
          parts.year,
          parts.month,
          parts.day,
          parts.hour + 1,
          0,
          0
        )
      : zonedDateUtcMs(
          timeZone,
          parts.year,
          parts.month,
          parts.day + 1,
          0,
          0,
          0
        )
  const days = presetDays[search.range === "custom" ? "30d" : search.range]
  return {
    start: new Date(endMs - days * dayMs).toISOString(),
    end: new Date(endMs).toISOString(),
    grain: grainFor(days * dayMs),
  }
}

function parseDateInput(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(
    value.trim()
  )
  if (!match) return null
  const hasTime = match[4] !== undefined && match[5] !== undefined
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: hasTime ? Number(match[4]) : 0,
    minute: hasTime ? Number(match[5]) : 0,
    hasTime,
  }
}

const liveWindowMs = 30 * 60_000
export const liveTickMs = 10_000

export function liveRange(now: number) {
  const endMs = Math.ceil(now / liveTickMs) * liveTickMs
  return {
    start: new Date(endMs - liveWindowMs).toISOString(),
    end: new Date(endMs).toISOString(),
    grain: "minute" as const,
  }
}

export type StatsFilters = {
  [K in Exclude<FilterKey, "actor">]?: string
} & {
  [K in `${OperatorFilterKey}_op`]?: FilterOperator
} & {
  actor?: ActorFilterValue
  goal?: string
  goal_op?: "is" | "is_not"
}

export function parseFilterValues(raw: string | undefined): string[] {
  if (raw === undefined || raw === "") return []
  return raw.split(multiValueSeparator).filter((value) => value.length > 0)
}

export function joinFilterValues(values: string[]): string | undefined {
  const cleaned = values.filter((value) => value.length > 0)
  if (cleaned.length === 0) return undefined
  return cleaned.join(multiValueSeparator)
}

export function operatorKey(key: OperatorFilterKey): `${OperatorFilterKey}_op` {
  return `${key}_op`
}

export function operatorFromSearch(
  search: SiteSearch,
  key: OperatorFilterKey
): FilterOperator {
  return search[operatorKey(key)] ?? "is"
}

export function filtersFromSearch(search: StatsSearch): StatsFilters {
  const filters: StatsFilters = {}
  if (search.actor !== undefined) filters.actor = search.actor
  if (search.goal !== undefined) {
    filters.goal = search.goal
    if (search.goal_op === "is_not") filters.goal_op = "is_not"
  }
  for (const key of filterKeys) {
    if (key === "actor") continue
    const value = search[key]
    if (value !== undefined) filters[key] = value
    const op = search[operatorKey(key)]
    if (op !== undefined && op !== "is") filters[operatorKey(key)] = op
  }
  return filters
}

export function dependentFilters(key: FilterKey): Partial<SiteSearch> {
  switch (key) {
    case "referrer":
      return {
        referrer_path: undefined,
        referrer_path_op: undefined,
      }
    case "event":
      return {
        prop: undefined,
        prop_value: undefined,
        prop_op: undefined,
        prop_value_op: undefined,
      }
    case "prop":
      return { prop_value: undefined, prop_value_op: undefined }
    case "actor":
    case "actor_provider":
    case "actor_purpose":
    case "http_status":
    case "source":
    case "path":
    case "referrer_path":
    case "country":
    case "city":
    case "browser":
    case "device":
    case "os":
    case "screen":
    case "prop_value":
    case "utm_source":
    case "utm_medium":
    case "utm_campaign":
    case "utm_content":
    case "utm_term":
      return {}
    default: {
      const exhaustive: never = key
      return exhaustive
    }
  }
}

export function clearFilterPatch(key: FilterKey): Partial<SiteSearch> {
  if (key === "actor") {
    return { actor: undefined, ...dependentFilters(key) }
  }
  return {
    ...dependentFilters(key),
    [key]: undefined,
    [operatorKey(key)]: undefined,
  }
}

export function activeFilterChips(search: SiteSearch) {
  const chips: Array<{
    key: FilterKey | "goal"
    value: string
    operator: FilterOperator
  }> = []
  if (search.goal !== undefined) {
    chips.push({
      key: "goal",
      value: search.goal,
      operator: search.goal_op === "is_not" ? "is_not" : "is",
    })
  }
  for (const key of filterKeys) {
    if (key === "actor") continue
    if (search[key] === undefined) continue
    chips.push({
      key,
      value: search[key],
      operator: operatorFromSearch(search, key),
    })
  }
  return chips
}

export const filterLabels: Record<FilterKey | "goal", string> = {
  actor: "Actor",
  actor_provider: "Provider",
  actor_purpose: "Purpose",
  http_status: "Status",
  source: "Channel",
  path: "Page",
  referrer: "Referrer",
  referrer_path: "Referrer path",
  country: "Country",
  city: "City",
  browser: "Browser",
  device: "Device",
  os: "OS",
  screen: "Screen",
  event: "Event",
  prop: "Property",
  prop_value: "Property value",
  utm_source: "UTM source",
  utm_medium: "UTM medium",
  utm_campaign: "UTM campaign",
  utm_content: "UTM content",
  utm_term: "UTM term",
  goal: "Goal",
}

export function goalNarrowsToConversions(search: {
  goal?: string
  goal_op?: "is" | "is_not"
}) {
  return search.goal !== undefined && search.goal_op !== "is_not"
}

export const filterOperatorLabels: Record<FilterOperator, string> = {
  is: "is",
  is_not: "is not",
  contains: "contains",
  not_contains: "does not contain",
}

export const compareModeLabels: Record<CompareMode, string> = {
  off: "Compare off",
  previous: "Previous period",
  yoy: "Year over year",
  custom: "Custom period",
}

export const actorFilterLabels: Record<ActorFilterValue, string> = {
  human: "Human",
  agent: "Agent",
  crawler: "Crawler",
  bot: "Bot",
  unknown: "Unknown",
  all: "All actors",
}

export const metricLabels: Record<Metric, string> = {
  visitors: "Unique visitors",
  sessions: "Visits",
  views: "Pageviews",
  bounce: "Bounce rate",
  views_per_visit: "Views per visit",
  duration: "Visit duration",
  signups: "Signups",
}

export const rangeLabels: Record<RangePreset, string> = {
  "1d": "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "90 days",
  "12m": "12 months",
  custom: "Custom",
}

export type TrafficMetric =
  | "visitors"
  | "sessions"
  | "views"
  | "bounce"
  | "views_per_visit"
  | "duration"
export type ChartTrafficMetric =
  | "visitors"
  | "sessions"
  | "views"
  | "bounce"
  | "duration"

export function trafficMetricFromSearch(metric: Metric): TrafficMetric {
  switch (metric) {
    case "visitors":
    case "sessions":
    case "views":
    case "bounce":
    case "views_per_visit":
    case "duration":
      return metric
    case "signups":
      return "visitors"
    default: {
      const exhaustive: never = metric
      return exhaustive
    }
  }
}

export function chartMetricFromTraffic(
  metric: TrafficMetric
): ChartTrafficMetric {
  switch (metric) {
    case "visitors":
    case "sessions":
    case "views":
    case "bounce":
    case "duration":
      return metric
    case "views_per_visit":
      return "visitors"
    default: {
      const exhaustive: never = metric
      return exhaustive
    }
  }
}

function shiftRangeByYears(
  range: { start: string; end: string; grain: Grain },
  years: number,
  timeZone: string
) {
  const startMs = Date.parse(range.start)
  const endMs = Date.parse(range.end)
  const startParts = zonedParts(startMs, timeZone)
  const endParts = zonedParts(endMs, timeZone)
  const nextStart = zonedDateUtcMs(
    timeZone,
    startParts.year + years,
    startParts.month,
    startParts.day,
    startParts.hour,
    startParts.minute,
    startParts.second
  )
  const nextEnd = zonedDateUtcMs(
    timeZone,
    endParts.year + years,
    endParts.month,
    endParts.day,
    endParts.hour,
    endParts.minute,
    endParts.second
  )
  return {
    start: new Date(nextStart).toISOString(),
    end: new Date(nextEnd).toISOString(),
    grain: range.grain,
  }
}

export function comparisonRangeFromSearch(
  search: SiteSearch,
  primary: { start: string; end: string; grain: Grain }
): { start: string; end: string; grain: Grain } | null {
  const timeZone = search.tz || "UTC"
  const mode = search.compare ?? "off"
  switch (mode) {
    case "off":
    case "previous": {
      const startMs = Date.parse(primary.start)
      const endMs = Date.parse(primary.end)
      const duration = Math.max(0, endMs - startMs)
      return {
        start: new Date(startMs - duration).toISOString(),
        end: new Date(startMs).toISOString(),
        grain: primary.grain,
      }
    }
    case "yoy":
      return shiftRangeByYears(primary, -1, timeZone)
    case "custom": {
      if (!search.compareFrom || !search.compareTo) return null
      return rangeFromSearch({
        range: "custom",
        from: search.compareFrom,
        to: search.compareTo,
        tz: timeZone,
      })
    }
    default: {
      const exhaustive: never = mode
      return exhaustive
    }
  }
}

export function formatDurationMs(ms: number | null | undefined) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "—"
  const totalSeconds = Math.round(ms / 1000)
  if (totalSeconds < 60) return `${totalSeconds}s`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) {
    return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`
  }
  const hours = Math.floor(minutes / 60)
  const remMinutes = minutes % 60
  return remMinutes === 0 ? `${hours}h` : `${hours}h ${remMinutes}m`
}
