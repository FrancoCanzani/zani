import { and, desc, eq } from "drizzle-orm"
import { Hono } from "hono"

import { scenarios } from "@zani-analytics/playground"

import { siteSimulation } from "../../../../db/schema"
import { createDb } from "../../../../lib/db"
import { requireSession } from "../../../../middleware/session"
import { requireWorkspaceMember } from "../../../../middleware/workspace"
import type { AppEnv } from "../../../../types"
import { workspaceFromContext } from "../../workspaces/lib/context"
import { loadSite } from "../lib/load"
import { rejectUnlessPlayground } from "../lib/simulations/dev-only"
import { buildSimulationResult } from "../lib/simulations/results"
import {
  serializeScenario,
  serializeSimulation,
} from "../lib/simulations/serialize"
import { loadSimulationTimeline } from "../lib/simulations/timeline"

export const get = new Hono<AppEnv>()
  .get("/scenarios", requireSession, requireWorkspaceMember, async (c) => {
    const denied = rejectUnlessPlayground(c)
    if (denied) return denied
    return c.json(
      {
        scenarios: scenarios.map(serializeScenario),
      },
      200
    )
  })
  .get("/", requireSession, requireWorkspaceMember, async (c) => {
    const denied = rejectUnlessPlayground(c)
    if (denied) return denied

    const current = workspaceFromContext(c.var)
    const db = createDb(c.env)
    const matched = await loadSite(
      db,
      current.workspace.id,
      c.req.param("siteId") ?? ""
    )
    if (!matched) {
      return c.json({ error: "not_found" as const }, 404)
    }

    const rows = await db
      .select()
      .from(siteSimulation)
      .where(eq(siteSimulation.siteId, matched.id))
      .orderBy(desc(siteSimulation.createdAt))
      .limit(50)

    return c.json(
      {
        simulations: rows.map((row) =>
          serializeSimulation(row, { siteDomain: matched.domain })
        ),
      },
      200
    )
  })
  .get("/:simulationId", requireSession, requireWorkspaceMember, async (c) => {
    const denied = rejectUnlessPlayground(c)
    if (denied) return denied

    const current = workspaceFromContext(c.var)
    const db = createDb(c.env)
    const matched = await loadSite(
      db,
      current.workspace.id,
      c.req.param("siteId") ?? ""
    )
    if (!matched) {
      return c.json({ error: "not_found" as const }, 404)
    }

    const [row] = await db
      .select()
      .from(siteSimulation)
      .where(
        and(
          eq(siteSimulation.id, c.req.param("simulationId")),
          eq(siteSimulation.siteId, matched.id)
        )
      )
      .limit(1)
    if (!row) {
      return c.json({ error: "not_found" as const }, 404)
    }

    const timeline = await loadSimulationTimeline(db, matched.id, row.id)
    let result = row.resultJson
      ? serializeSimulation(row).result
      : null
    if (
      !result &&
      (row.status === "completed" ||
        row.status === "failed" ||
        row.status === "stopped")
    ) {
      const built = await buildSimulationResult(
        db,
        matched.id,
        row.id,
        row.scenarioId,
        JSON.parse(row.errorsJson || "[]"),
        JSON.parse(row.diagnosticsJson || "[]")
      )
      result = built
      await db
        .update(siteSimulation)
        .set({
          resultJson: JSON.stringify(built),
          eventsGenerated: built.eventsGenerated,
        })
        .where(eq(siteSimulation.id, row.id))
    }

    const simulation = serializeSimulation(row, {
      siteDomain: matched.domain,
    })
    if (result) simulation.result = result

    return c.json(
      {
        simulation,
        timeline,
        site: {
          id: matched.id,
          name: matched.name,
          domain: matched.domain,
        },
      },
      200
    )
  })
