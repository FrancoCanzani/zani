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

export function validTimeZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone })
    return true
  } catch {
    return false
  }
}

let offsetFormatter: Intl.DateTimeFormat | undefined
let lastZone: string | undefined

function zonedOffsetMs(ms: number, timeZone: string) {
  if (!offsetFormatter || lastZone !== timeZone) {
    offsetFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
      hour: "2-digit",
    })
    lastZone = timeZone
  }
  const parts = offsetFormatter.formatToParts(ms)
  const raw = parts.find((part) => part.type === "timeZoneName")?.value
  if (!raw || raw === "GMT" || raw === "UTC") return 0
  const match = raw.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/)
  if (!match) return 0
  const sign = match[1] === "-" ? -1 : 1
  const hours = Number(match[2] ?? 0)
  const minutes = Number(match[3] ?? 0)
  return sign * (hours * hourMs + minutes * 60_000)
}

export function zonedDateUtcMs(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second)
  if (timeZone === "UTC") return utcGuess
  const early = utcGuess - zonedOffsetMs(utcGuess - dayMs, timeZone)
  const late = utcGuess - zonedOffsetMs(utcGuess + dayMs, timeZone)
  if (early === late) return early
  if (early + zonedOffsetMs(early, timeZone) === utcGuess) return early
  if (late + zonedOffsetMs(late, timeZone) === utcGuess) return late
  return Math.max(early, late)
}

type Grain = "minute" | "hour" | "day" | "week"

export function bucketStarts(
  start: number,
  end: number,
  grain: Grain,
  timeZone = "UTC"
) {
  const starts: number[] = []
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start ||
    end - start > 400 * dayMs
  )
    return starts
  if (grain === "minute" || grain === "hour") {
    const size = grain === "minute" ? 60_000 : hourMs
    const offset = zonedOffsetMs(start, timeZone)
    const first = Math.floor((start + offset) / size) * size - offset
    for (let at = first; at < end; at += size) starts.push(at)
    return starts
  }
  const { year, month, day } = zonedParts(start, timeZone)
  const step = grain === "day" ? 1 : 7
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const first = grain === "week" ? day - ((weekday + 6) % 7) : day
  for (let date = first; ; date += step) {
    const at = zonedDateUtcMs(timeZone, year, month, date)
    if (at >= end) return starts
    if (at !== starts.at(-1)) starts.push(at)
  }
}
