import { and, eq } from "drizzle-orm"

import { site } from "../../../../db/schema"
import type { Database } from "../../../../lib/db"

export async function loadSite(
  db: Database,
  workspaceId: string,
  siteId: string
) {
  const [byId] = await db
    .select()
    .from(site)
    .where(and(eq(site.id, siteId), eq(site.workspaceId, workspaceId)))
    .limit(1)
  if (byId) return byId

  const domain = siteId.trim().toLowerCase()
  const matches = await db
    .select()
    .from(site)
    .where(and(eq(site.domain, domain), eq(site.workspaceId, workspaceId)))

  matches.sort((left, right) => {
    if ((left.revokedAt === null) !== (right.revokedAt === null)) {
      return left.revokedAt === null ? -1 : 1
    }
    return right.createdAt - left.createdAt
  })

  return matches[0] ?? null
}
