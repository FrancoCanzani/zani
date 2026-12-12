import { expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core"
import { sql } from "drizzle-orm"
import { bucketStarts, hourMs, zonedDateUtcMs } from "./calendar"
import {
  comparisonRangeFromSearch,
  filtersFromSearch,
  previousPeriod,
  rangeFromSearch,
  siteSearchSchema,
} from "../../frontend/features/sites/lib/search"
import {
  changePercent,
  formatRate,
  formatShare,
  viewsPerVisit,
  formatViewsPerVisit,
} from "../../frontend/features/sites/lib/metrics"
import { bucketSql } from "../routes/v1/sites/lib/stats"

const tz = "Europe/Madrid"

test("date-only ranges include every local hour on both DST changes", () => {
  for (const [date, length] of [
    ["2026-03-29", 23],
    ["2026-10-25", 25],
  ] as const) {
    const range = rangeFromSearch({ range: "custom", from: date, to: date, tz })
    const start = Date.parse(range.start)
    const end = Date.parse(range.end)
    expect(range.grain).toBe("hour")
    expect(bucketStarts(start, end, range.grain, tz)).toHaveLength(length)
    expect(end - start).toBe(length * hourMs)
    expect(start - Date.parse(previousPeriod(range, tz).start)).toBe(
      24 * hourMs
    )
  }
  expect(
    new Date(zonedDateUtcMs("America/New_York", 2026, 3, 8, 4)).toISOString()
  ).toBe("2026-03-08T08:00:00.000Z")
})

test("SQL and chart agree at local day and week boundaries across both clock changes", () => {
  const db = new Database(":memory:")
  try {
    for (const grain of ["day", "week"] as const) {
      const start = Date.parse("2026-01-01")
      const end = Date.parse("2027-01-01")
      const starts = bucketStarts(start, end, grain, tz)
      const bucket = bucketSql({ start, end, grain }, tz, sql`instant`)
      const query = new SQLiteSyncDialect().sqlToQuery(
        sql`select ${bucket} from (select ? as instant)`
      )
      const statement = db.prepare(query.sql)
      for (let i = 1; i < starts.length; i++) {
        const at = starts[i]!
        expect(statement.values(at)[0]![0]).toBe(at)
        expect(statement.values(at - 1)[0]![0]).toBe(starts[i - 1])
      }
    }
  } finally {
    db.close()
  }
})

test("year-over-year comparisons keep February 29 and February 28 nonempty", () => {
  for (const date of ["2024-02-28", "2024-02-29"]) {
    const search = siteSearchSchema.parse({
      range: "custom",
      from: date,
      to: date,
      tz: "UTC",
      compare: "yoy",
    })
    const previous = comparisonRangeFromSearch(search, rangeFromSearch(search))
    expect(previous?.start).toBe("2023-02-28T00:00:00.000Z")
    expect(previous?.end).toBe("2023-03-01T00:00:00.000Z")
  }
})

test("disabled or incomplete comparison has no previous period", () => {
  for (const compare of ["off", "custom"]) {
    const search = siteSearchSchema.parse({ range: "7d", tz, compare })
    expect(
      comparisonRangeFromSearch(search, rangeFromSearch(search))
    ).toBeNull()
  }
})

test("comparison deltas distinguish a zero baseline, a decline and a fractional change", () => {
  expect(changePercent(0, 0)).toBeNull()
  expect(changePercent(1, 0)).toBeNull()
  expect(changePercent(0, 10)).toBe(-100)
  expect(changePercent(9, 8)).toBe(12.5)
  expect(changePercent(0.2, 0.25)).toBe(-20)
  expect(formatRate(null)).toBe("—")
  expect(formatRate(1 / 20000)).toBe("<0.01%")
})

test("dashboard shares use the same precision as rates", () => {
  expect(formatShare(0, 0)).toBe("0%")
  expect(formatShare(1, 3)).toBe("33.3%")
  expect(formatShare(1, 20000)).toBe("<0.01%")
  expect(formatShare(11, 10)).toBe("100%")
})

test("dashboard starts with all actors and previous-period comparisons", () => {
  const search = siteSearchSchema.parse({})
  expect(filtersFromSearch(search).actor).toBe("all")
  expect(search.compare).toBe("previous")
  const range = rangeFromSearch(search)
  expect(comparisonRangeFromSearch(search, range)?.end).toBe(range.start)
  for (const compare of ["off", false, "false"]) {
    const filtered = siteSearchSchema.parse({ actor: "human", compare })
    expect(filtersFromSearch(filtered).actor).toBe("human")
    expect(comparisonRangeFromSearch(filtered, range)).toBeNull()
  }
})

test("views per visit uses totals and leaves empty visit buckets blank", () => {
  expect(viewsPerVisit({ views: 7, sessions: 3 })).toBe(7 / 3)
  expect(formatViewsPerVisit(7 / 3)).toBe((2.33).toLocaleString())
  expect(viewsPerVisit({ views: 0, sessions: 0 })).toBeNull()
  expect(formatViewsPerVisit(null)).toBe("—")
  expect(viewsPerVisit({ views: 0, sessions: 2 })).toBe(0)
})
