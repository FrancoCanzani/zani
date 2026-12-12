import type { SQL } from "drizzle-orm"
import { and, asc, eq, inArray, or, sql } from "drizzle-orm"

import { event, siteConversion } from "../../../../db/schema"
import type { Database } from "../../../../lib/db"

import { pathPatternToLike } from "./filters"
import { systemEventNames } from "./range"
import type { ConversionKind } from "./schema"
import { asNumber, bucketSql, type StatsRange } from "./stats"

export type ConversionDefinition = {
  id: string
  kind: ConversionKind
  eventName: string
  pathPattern: string
  label: string
  createdAt: number
}

export function isReservedConversionName(name: string) {
  return (systemEventNames as readonly string[]).includes(name)
}

export function parseConversionKind(
  value: string | null | undefined
): ConversionKind {
  return value === "page" ? "page" : "event"
}

export function conversionMatchCondition(
  definitions: Array<
    Pick<ConversionDefinition, "kind" | "eventName" | "pathPattern">
  >
): SQL | undefined {
  const parts: SQL[] = []
  const eventNames = definitions
    .filter((row) => row.kind === "event" && row.eventName)
    .map((row) => row.eventName)
  if (eventNames.length > 0) {
    parts.push(inArray(event.name, eventNames))
  }
  for (const row of definitions) {
    if (row.kind !== "page" || !row.pathPattern) continue
    parts.push(
      and(
        eq(event.name, "pageview"),
        sql`${event.path} like ${pathPatternToLike(row.pathPattern)} escape '\\'`
      )!
    )
  }
  if (parts.length === 0) return undefined
  if (parts.length === 1) return parts[0]
  return or(...parts)
}

export async function listConversionDefinitions(
  db: Database,
  siteId: string
): Promise<ConversionDefinition[]> {
  const rows = await db
    .select({
      id: siteConversion.id,
      kind: siteConversion.kind,
      eventName: siteConversion.eventName,
      pathPattern: siteConversion.pathPattern,
      label: siteConversion.label,
      createdAt: siteConversion.createdAt,
    })
    .from(siteConversion)
    .where(eq(siteConversion.siteId, siteId))
    .orderBy(asc(siteConversion.createdAt))

  return rows.map((row) => ({
    id: row.id,
    kind: parseConversionKind(row.kind),
    eventName: row.eventName,
    pathPattern: row.pathPattern,
    label: row.label,
    createdAt: row.createdAt,
  }))
}

export async function getConversionDefinition(
  db: Database,
  siteId: string,
  conversionId: string
) {
  const definitions = await listConversionDefinitions(db, siteId)
  return definitions.find((row) => row.id === conversionId) ?? null
}

export type TrafficGoalRow = {
  id: string
  kind: ConversionKind
  label: string
  match: string
  uniques: number
  total: number
  conversionRate: number | null
}

export function visitorAudience(where: SQL | undefined) {
  return sql`exists (
    select 1 from (
      select ${event.visitorId} as who, min(${event.timestamp}) as first_at
      from ${event} where ${where} group by ${event.visitorId}
    ) as audience
    where audience.who = ${event.visitorId} and audience.first_at <= ${event.timestamp}
  )`
}

export async function loadTrafficGoals(
  db: Database,
  siteId: string,
  goalScope: SQL | undefined,
  visitors: number
): Promise<TrafficGoalRow[]> {
  const definitions = await listConversionDefinitions(db, siteId)
  if (definitions.length === 0) return []

  const rows: TrafficGoalRow[] = []
  // Limit bound parameters while sharing the audience scan across goals.
  for (let offset = 0; offset < definitions.length; offset += 10) {
    const group = definitions.slice(offset, offset + 10)
    const fields: Record<string, SQL<number>> = {}
    for (const [index, definition] of group.entries()) {
      const match = conversionMatchCondition([definition]) ?? sql`0`
      fields[`total${index}`] = sql<number>`count(*) filter (where ${match})`
      fields[`unique${index}`] =
        sql<number>`count(distinct ${event.visitorId}) filter (where ${match})`
    }
    const [counts] = await db.select(fields).from(event).where(goalScope)
    for (const [index, definition] of group.entries()) {
      const uniques = asNumber(counts?.[`unique${index}`])
      rows.push({
        id: definition.id,
        kind: definition.kind,
        label: definition.label,
        match:
          definition.kind === "page"
            ? definition.pathPattern
            : definition.eventName,
        uniques,
        total: asNumber(counts?.[`total${index}`]),
        conversionRate: visitors > 0 ? uniques / visitors : null,
      })
    }
  }

  return rows.sort(
    (a, b) => b.total - a.total || a.label.localeCompare(b.label)
  )
}

export async function loadGoalSeries(
  db: Database,
  goalScope: SQL | undefined,
  range: StatsRange,
  match: SQL,
  timeZone?: string
) {
  const bucket = bucketSql(range, timeZone)
  const rows = await db
    .select({
      bucket,
      views: sql<number>`count(*)`,
      visitors: sql<number>`count(distinct ${event.visitorId})`,
    })
    .from(event)
    .where(and(goalScope, match))
    .groupBy(bucket)
    .orderBy(asc(bucket))

  return rows.map((row) => ({
    bucket: asNumber(row.bucket),
    series: "",
    views: asNumber(row.views),
    visitors: asNumber(row.visitors),
    sessions: 0,
  }))
}

function goalVisitorSelect(goalScope: SQL | undefined, match: SQL) {
  return sql`(
    select ${event.visitorId}
    from ${event}
    where ${and(goalScope, match)}
  )`
}

export function goalVisitorCondition(
  goalScope: SQL | undefined,
  match: SQL
): SQL {
  return sql`exists (
    select 1 from (
      select ${event.visitorId} as who, max(${event.timestamp}) as last_at
      from ${event} where ${and(goalScope, match)} group by ${event.visitorId}
    ) as conversions
    where conversions.who = ${event.visitorId} and conversions.last_at >= ${event.timestamp}
  )`
}

export function goalVisitorIncludedCondition(
  goalScope: SQL | undefined,
  match: SQL
): SQL {
  return sql`${event.visitorId} in ${goalVisitorSelect(goalScope, match)}`
}

export function goalVisitorExcludedCondition(
  goalScope: SQL | undefined,
  match: SQL
): SQL {
  return sql`${event.visitorId} not in ${goalVisitorSelect(goalScope, match)}`
}
