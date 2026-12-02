import { and, eq, gte, lt } from "drizzle-orm"

import { liveEventCondition, liveSessionCondition } from "../../../../lib/actor"
import { analyticsSession, event } from "../../../../db/schema"

import type { StatsRange } from "./stats"

export const systemEventNames = ["pageview", "identify", "agent_identify"] as const

export function eventRangeWhere(siteId: string, range: StatsRange) {
  return and(
    eq(event.siteId, siteId),
    gte(event.timestamp, range.start),
    lt(event.timestamp, range.end),
    liveEventCondition()
  )
}

export function sessionRangeWhere(siteId: string, range: StatsRange) {
  return and(
    eq(analyticsSession.siteId, siteId),
    gte(analyticsSession.startedAt, range.start),
    lt(analyticsSession.startedAt, range.end),
    liveSessionCondition()
  )
}
