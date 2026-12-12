import { sql } from "drizzle-orm"

import { visitor } from "../../../../db/schema"
import { createDb } from "../../../../lib/db"
import { newId } from "../../../../lib/utils"

type Db = ReturnType<typeof createDb>

export type FirstTouch = {
  firstPath: string
  firstReferrerHost: string
  firstReferrerPath: string
  firstUtmSource: string
  firstUtmMedium: string
  firstUtmCampaign: string
  firstUtmContent: string
  firstUtmTerm: string
}

export function upsertVisitor(
  db: Db,
  input: {
    siteId: string
    anonymousId: string
    now: number
    firstTouch: FirstTouch
    userId?: string
    email?: string
  }
) {
  const userId = input.userId?.trim() ?? ""
  const email = input.email?.trim().toLowerCase() ?? ""
  const identifying = Boolean(userId || email)
  return db
    .insert(visitor)
    .values({
      id: newId(),
      siteId: input.siteId,
      anonymousId: input.anonymousId,
      userId,
      email,
      ...input.firstTouch,
      firstSeenAt: input.now,
      lastSeenAt: input.now,
      identifiedAt: identifying ? input.now : null,
    })
    .onConflictDoUpdate({
      target: [visitor.siteId, visitor.anonymousId],
      set: {
        lastSeenAt: sql`max(${visitor.lastSeenAt}, ${input.now})`,
        ...(userId ? { userId } : {}),
        ...(email ? { email } : {}),
        ...(identifying
          ? {
              identifiedAt: sql`coalesce(${visitor.identifiedAt}, ${input.now})`,
            }
          : {}),
      },
    })
}
