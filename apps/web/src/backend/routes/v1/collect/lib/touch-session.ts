import { sql } from "drizzle-orm"

import { analyticsSession } from "../../../../db/schema"
import type { createDb } from "../../../../lib/db"
import type { SessionizeResult } from "./sessionize"

type Db = ReturnType<typeof createDb>

export async function touchAnalyticsSession(
  db: Db,
  input: {
    siteId: string
    session: SessionizeResult
    actorType: string
    actorProvider: string
    ingestChannel: string
    timestamp: number
    path: string
    eventName: string
    simulationId?: string
  }
) {
  const isPageview = input.eventName === "pageview"
  const simulationId = input.simulationId?.trim() || ""
  await db
    .insert(analyticsSession)
    .values({
      id: input.session.sessionId,
      siteId: input.siteId,
      visitorId: input.session.visitorId,
      journeyId: input.session.journeyId,
      sessionKind: input.session.sessionKind,
      actorType: input.actorType,
      actorProvider: input.actorProvider,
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
        endedAt: sql`max(${analyticsSession.endedAt}, ${input.timestamp})`,
        eventCount: sql`${analyticsSession.eventCount} + 1`,
        pageviewCount: isPageview
          ? sql`${analyticsSession.pageviewCount} + 1`
          : sql`${analyticsSession.pageviewCount}`,
        exitPath: input.path,
        landingPath: isPageview
          ? sql`case when ${analyticsSession.landingPath} = '' then ${input.path} else ${analyticsSession.landingPath} end`
          : sql`${analyticsSession.landingPath}`,
        actorType: input.actorType,
        actorProvider: input.actorProvider,
        journeyId: input.session.journeyId,
        sessionKind: input.session.sessionKind,
        taskId: input.session.taskId,
        simulationId: sql`case when ${analyticsSession.simulationId} = '' then ${simulationId} else ${analyticsSession.simulationId} end`,
      },
    })
}
