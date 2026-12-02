import { eq } from "drizzle-orm"

import { site } from "../../../../../db/schema"
import type { createDb } from "../../../../../lib/db"
import { randomToken, sha256Hex } from "../../../../../lib/utils"

type Db = ReturnType<typeof createDb>
type SiteRow = typeof site.$inferSelect

export async function resolvePlaygroundWriteKey(
  db: Db,
  matched: SiteRow,
  candidate: string | undefined
): Promise<string> {
  const provided = candidate?.trim() || ""
  if (provided) {
    const hash = await sha256Hex(provided)
    if (hash === matched.writeKeyHash) return provided
  }

  const writeKey = randomToken()
  await db
    .update(site)
    .set({ writeKeyHash: await sha256Hex(writeKey) })
    .where(eq(site.id, matched.id))
  return writeKey
}
