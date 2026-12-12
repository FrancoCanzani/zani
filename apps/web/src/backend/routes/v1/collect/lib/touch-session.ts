import { sql } from "drizzle-orm"

import { analyticsSession } from "../../../../db/schema"
import type { createDb } from "../../../../lib/db"
import type { SessionizeResult } from "./sessionize"

type Db = ReturnType<typeof createDb>

export function touchAnalyticsSession(
  db: Db,
  input: {
    siteId: string
    session: SessionizeResult
    actorType: string
    actorProvider: string
    actorVerified?: number
    ingestChannel: string
    timestamp: number
    path: string
    eventName: string
    simulationId?: string
  }
) {
  const isPageview = input.eventName === "pageview"
  const simulationId = input.simulationId?.trim() || ""
  const actorVerified = input.actorVerified ? 1 : 0
  return db
    .insert(analyticsSession)
    .values({
      id: input.session.sessionId,
      siteId: input.siteId,
      visitorId: input.session.visitorId,
      journeyId: input.session.journeyId,
      sessionKind: input.session.sessionKind,
      actorType: input.actorType,
      actorProvider: input.actorProvider,
      actorVerified,
      ingestChannel: input.ingestChannel,
      taskId: input.session.taskId,
      simulationId,
      startedAt: input.timestamp,
      endedAt: input.timestamp,
      eventCount: 1,
      pageviewCount: isPageview ? 1 : 0,
      entryPath: input.path,
      exitPath: input.path,
      landingPath: isPageview ? input.path : "",
    })
    .onConflictDoUpdate({
      target: analyticsSession.id,
      set: {
        startedAt: sql`min(${analyticsSession.startedAt}, ${input.timestamp})`,
        entryPath: sql`case when ${input.timestamp} < ${analyticsSession.startedAt} then ${input.path} else ${analyticsSession.entryPath} end`,
        endedAt: sql`max(${analyticsSession.endedAt}, ${input.timestamp})`,
        eventCount: sql`${analyticsSession.eventCount} + 1`,
        pageviewCount: isPageview
          ? sql`${analyticsSession.pageviewCount} + 1`
          : sql`${analyticsSession.pageviewCount}`,
        exitPath: sql`case when ${input.timestamp} >= ${analyticsSession.endedAt} then ${input.path} else ${analyticsSession.exitPath} end`,
        landingPath: isPageview
          ? sql`case when ${analyticsSession.landingPath} = '' or ${input.timestamp} < ${analyticsSession.startedAt} then ${input.path} else ${analyticsSession.landingPath} end`
          : sql`${analyticsSession.landingPath}`,
        actorType: input.actorType,
        actorProvider: input.actorProvider,
        actorVerified: sql`max(${analyticsSession.actorVerified}, ${actorVerified})`,
        journeyId: input.session.journeyId,
        sessionKind: input.session.sessionKind,
        taskId: input.session.taskId,
        simulationId: sql`case when ${analyticsSession.simulationId} = '' then ${simulationId} else ${analyticsSession.simulationId} end`,
      },
    })
}
