import { and, eq, isNull } from "drizzle-orm"

import { site } from "../../../../db/schema"
import type { Database } from "../../../../lib/db"
import { sha256Hex } from "../../../../lib/utils"
import { originAllowed, originHost } from "../../collect/lib/origin"
import { resolveAcceptedSimulationId } from "../../collect/lib/resolve-simulation"

export async function resolveSiteFromWriteKey(
  db: Database,
  writeKey: string,
  origin: string | undefined,
  options?: {
    environment?: string
    simulationId?: string
  }
) {
  const hash = await sha256Hex(writeKey)
  const [matched] = await db
    .select()
    .from(site)
    .where(and(eq(site.writeKeyHash, hash), isNull(site.revokedAt)))
    .limit(1)
  if (!matched) return { error: "unauthorized" as const }

  const simulationId = await resolveAcceptedSimulationId(
    db,
    matched.id,
    options?.simulationId
  )
  const playgroundOriginBypass =
    options?.environment === "development" && simulationId !== ""

  const host = originHost(origin)
  if (!playgroundOriginBypass && !originAllowed(host, matched.domain)) {
    return { error: "origin" as const, domain: matched.domain }
  }

  return { site: matched, simulationId }
}
