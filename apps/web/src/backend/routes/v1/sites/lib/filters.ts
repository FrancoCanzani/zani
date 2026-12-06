import type { AnyColumn, SQL } from "drizzle-orm"
import { and, eq, inArray, notInArray, or, sql } from "drizzle-orm"

import { event, eventProp } from "../../../../db/schema"

import {
  filterKeys,
  filterOperators,
  type FilterKey,
  type FilterOperator,
} from "./schema"

export const multiValueSeparator = "\n"

export function parseFilterValues(raw: string | undefined): string[] {
  if (raw === undefined || raw === "") return []
  return raw.split(multiValueSeparator).filter((value) => value.length > 0)
}

export function joinFilterValues(values: string[]): string | undefined {
  const cleaned = values.filter((value) => value.length > 0)
  if (cleaned.length === 0) return undefined
  return cleaned.join(multiValueSeparator)
}

export function parseFilterOperator(
  value: string | undefined
): FilterOperator {
  if (value && filterOperators.includes(value as FilterOperator)) {
    return value as FilterOperator
  }
  return "is"
}

function escapeLike(value: string) {
  return value.replace(/([\\%_])/g, "\\$1")
}

export function pathPatternToLike(pattern: string) {
  const trimmed = pattern.trim()
  if (!trimmed) return "%"
  return escapeLike(trimmed).replaceAll("\\*", "*").replaceAll("*", "%")
}

export function columnMatch(
  column: AnyColumn,
  operator: FilterOperator,
  values: string[]
): SQL | undefined {
  if (values.length === 0) return undefined
  switch (operator) {
    case "is":
      return values.length === 1
        ? eq(column, values[0]!)
        : inArray(column, values)
    case "is_not":
      return values.length === 1
        ? sql`${column} != ${values[0]!}`
        : notInArray(column, values)
    case "contains": {
      const parts = values.map(
        (value) =>
          sql`${column} like ${`%${escapeLike(value)}%`} escape '\\'` as SQL
      )
      return parts.length === 1 ? parts[0] : or(...parts)
    }
    case "not_contains": {
      const parts = values.map(
        (value) =>
          sql`${column} not like ${`%${escapeLike(value)}%`} escape '\\'` as SQL
      )
      return parts.length === 1 ? parts[0] : and(...parts)
    }
    default: {
      const exhaustive: never = operator
      return exhaustive
    }
  }
}

export type FilterQuery = Partial<Record<FilterKey, string | undefined>> &
  Partial<
    Record<`${Exclude<FilterKey, "actor">}_op`, string | undefined>
  > & {
    goal?: string
  }

export function operatorForKey(
  query: FilterQuery,
  key: Exclude<FilterKey, "actor">
): FilterOperator {
  return parseFilterOperator(query[`${key}_op`])
}

const stringFilterKeys = [
  "actor_provider",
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
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const satisfies ReadonlyArray<
  Exclude<
    FilterKey,
    "actor" | "actor_purpose" | "http_status" | "source" | "prop" | "prop_value"
  >
>

const dimensionColumns: Record<(typeof stringFilterKeys)[number], AnyColumn> =
  {
    actor_provider: event.actorProvider,
    path: event.path,
    referrer: event.referrerHost,
    referrer_path: event.referrerPath,
    country: event.country,
    city: event.city,
    browser: event.browser,
    device: event.device,
    os: event.os,
    screen: event.screen,
    event: event.name,
    utm_source: event.utmSource,
    utm_medium: event.utmMedium,
    utm_campaign: event.utmCampaign,
    utm_content: event.utmContent,
    utm_term: event.utmTerm,
  }

export function stringFilterConditions(query: FilterQuery): SQL[] {
  const conditions: SQL[] = []
  for (const key of stringFilterKeys) {
    const values = parseFilterValues(query[key])
    if (values.length === 0) continue
    const match = columnMatch(
      dimensionColumns[key],
      operatorForKey(query, key),
      values
    )
    if (match) conditions.push(match)
  }
  return conditions
}

export function propFilterConditions(query: FilterQuery): SQL[] {
  const conditions: SQL[] = []
  const propValues = parseFilterValues(query.prop)
  if (propValues.length > 0) {
    const match = columnMatch(
      eventProp.key,
      operatorForKey(query, "prop"),
      propValues
    )
    if (match) conditions.push(match)
  }
  const valueValues = parseFilterValues(query.prop_value)
  if (valueValues.length > 0) {
    const match = columnMatch(
      eventProp.value,
      operatorForKey(query, "prop_value"),
      valueValues
    )
    if (match) conditions.push(match)
  }
  return conditions
}

export function hasPropFilters(query: FilterQuery) {
  return (
    parseFilterValues(query.prop).length > 0 ||
    parseFilterValues(query.prop_value).length > 0 ||
    parseFilterValues(query.actor_purpose).length > 0 ||
    parseFilterValues(query.http_status).length > 0
  )
}

export function propFilterExistsCondition(query: FilterQuery): SQL | undefined {
  const parts: SQL[] = []
  const userConditions = propFilterConditions(query)
  if (userConditions.length > 0) {
    parts.push(
      sql`exists (select 1 from ${eventProp} where ${and(
        eq(eventProp.eventId, event.id),
        ...userConditions
      )})`
    )
  }
  const purposeValues = parseFilterValues(query.actor_purpose)
  if (purposeValues.length > 0) {
    const match = columnMatch(
      eventProp.value,
      operatorForKey(query, "actor_purpose"),
      purposeValues
    )
    if (match) {
      parts.push(
        sql`exists (select 1 from ${eventProp} where ${and(
          eq(eventProp.eventId, event.id),
          eq(eventProp.key, "$actor_purpose"),
          match
        )})`
      )
    }
  }
  const statusValues = parseFilterValues(query.http_status)
  if (statusValues.length > 0) {
    const match = columnMatch(
      eventProp.value,
      operatorForKey(query, "http_status"),
      statusValues
    )
    if (match) {
      parts.push(
        sql`exists (select 1 from ${eventProp} where ${and(
          eq(eventProp.eventId, event.id),
          eq(eventProp.key, "$http_status"),
          match
        )})`
      )
    }
  }
  if (parts.length === 0) return undefined
  return parts.length === 1 ? parts[0] : and(...parts)
}

void filterKeys
