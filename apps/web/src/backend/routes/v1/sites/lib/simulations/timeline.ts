import { and, asc, eq, inArray } from "drizzle-orm"

import { event, eventProp } from "../../../../../db/schema"
import type { Database } from "../../../../../lib/db"

export async function loadSimulationTimeline(
  db: Database,
  siteId: string,
  simulationId: string,
  limit = 500
) {
  const rows = await db
    .select({
      id: event.id,
      timestamp: event.timestamp,
      name: event.name,
      path: event.path,
      actorType: event.actorType,
      actorProvider: event.actorProvider,
      sessionId: event.sessionId,
      journeyId: event.journeyId,
      taskId: event.taskId,
      sessionKind: event.sessionKind,
      ingestChannel: event.ingestChannel,
      visitorId: event.visitorId,
      browser: event.browser,
      device: event.device,
      os: event.os,
      referrerHost: event.referrerHost,
      country: event.country,
      city: event.city,
    })
    .from(event)
    .where(and(eq(event.siteId, siteId), eq(event.simulationId, simulationId)))
    .orderBy(asc(event.timestamp))
    .limit(limit)

  const ids = rows.map((row) => row.id)
  const props =
    ids.length === 0
      ? []
      : await db
          .select({
            eventId: eventProp.eventId,
            key: eventProp.key,
            value: eventProp.value,
          })
          .from(eventProp)
          .where(
            and(eq(eventProp.siteId, siteId), inArray(eventProp.eventId, ids))
          )

  const propsByEvent = new Map<string, Array<{ key: string; value: string }>>()
  for (const prop of props) {
    const list = propsByEvent.get(prop.eventId) ?? []
    list.push({ key: prop.key, value: prop.value })
    propsByEvent.set(prop.eventId, list)
  }

  return rows.map((row) => ({
    id: row.id,
    timestamp: row.timestamp,
    name: row.name,
    path: row.path,
    actorType: row.actorType,
    actorProvider: row.actorProvider,
    sessionId: row.sessionId,
    journeyId: row.journeyId,
    taskId: row.taskId,
    sessionKind: row.sessionKind,
    ingestChannel: row.ingestChannel,
    visitorId: row.visitorId,
    browser: row.browser,
    device: row.device,
    os: row.os,
    referrerHost: row.referrerHost,
    country: row.country,
    city: row.city,
    properties: propsByEvent.get(row.id) ?? [],
    collectionStatus: "stored" as const,
  }))
}
