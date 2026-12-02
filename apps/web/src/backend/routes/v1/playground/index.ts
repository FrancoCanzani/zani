import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"

import { scenarioById } from "@zani-analytics/playground"

import { site, siteSimulation } from "../../../db/schema"
import { createDb } from "../../../lib/db"
import { sha256Hex } from "../../../lib/utils"
import type { AppEnv } from "../../../types"
import { playgroundEnabled } from "../sites/lib/simulations/dev-only"
import { buildSimulationResult } from "../sites/lib/simulations/results"
import { progressBodySchema } from "../sites/lib/simulations/schema"
import {
  readPendingScenario,
  serializeSimulation,
} from "../sites/lib/simulations/serialize"

async function authorizeRunner(c: {
  env: Env
  req: {
    header: (name: string) => string | undefined
    param: (name: string) => string
  }
}) {
  if (!playgroundEnabled(c.env)) {
    return { error: { status: 404 as const, body: { error: "not_found" as const } } }
  }
  const token = c.req.header("x-runner-token")?.trim()
  if (!token) {
    return {
      error: { status: 401 as const, body: { error: "unauthorized" as const } },
    }
  }

  const db = createDb(c.env)
  const [row] = await db
    .select()
    .from(siteSimulation)
    .where(eq(siteSimulation.id, c.req.param("simulationId")))
    .limit(1)
  if (!row?.runnerTokenHash) {
    return { error: { status: 404 as const, body: { error: "not_found" as const } } }
  }
  if ((await sha256Hex(token)) !== row.runnerTokenHash) {
    return {
      error: { status: 401 as const, body: { error: "unauthorized" as const } },
    }
  }
  if (row.runnerExpiresAt !== null && row.runnerExpiresAt < Date.now()) {
    return {
      error: { status: 401 as const, body: { error: "expired" as const } },
    }
  }

  const [matched] = await db
    .select()
    .from(site)
    .where(eq(site.id, row.siteId))
    .limit(1)
  if (!matched) {
    return { error: { status: 404 as const, body: { error: "not_found" as const } } }
  }

  return { db, row, matched }
}

export const playground = new Hono<AppEnv>()
  .get("/simulations/:simulationId/runner", async (c) => {
    const auth = await authorizeRunner(c)
    if ("error" in auth && auth.error) {
      return c.json(auth.error.body, auth.error.status)
    }
    const { db, row, matched } = auth as {
      db: ReturnType<typeof createDb>
      row: typeof siteSimulation.$inferSelect
      matched: typeof site.$inferSelect
    }

    const scenario =
      readPendingScenario(row.resultJson) ?? scenarioById(row.scenarioId)
    if (!scenario) {
      return c.json({ error: "unknown_scenario" as const }, 400)
    }

    if (row.status === "stopped" || row.status === "completed" || row.status === "failed") {
      return c.json({ error: "already_finished" as const }, 409)
    }

    if (row.runnerClaimedAt !== null) {
      // Claim is single-use; progress updates continue with the same token.
      return c.json({ error: "already_claimed" as const }, 409)
    }

    const now = Date.now()
    await db
      .update(siteSimulation)
      .set({
        status: "running",
        startedAt: row.startedAt ?? now,
        runnerClaimedAt: now,
        currentAction: "runner_claimed",
      })
      .where(eq(siteSimulation.id, row.id))

    row.status = "running"
    row.startedAt = row.startedAt ?? now
    row.runnerClaimedAt = now
    row.currentAction = "runner_claimed"

    return c.json(
      {
        simulation: serializeSimulation(row, { siteDomain: matched.domain }),
        scenario,
        site: {
          id: matched.id,
          domain: matched.domain,
        },
      },
      200
    )
  })
  .patch(
    "/simulations/:simulationId/progress",
    zValidator("json", progressBodySchema),
    async (c) => {
      const auth = await authorizeRunner(c)
      if ("error" in auth && auth.error) {
        return c.json(auth.error.body, auth.error.status)
      }
      const { db, row } = auth as {
        db: ReturnType<typeof createDb>
        row: typeof siteSimulation.$inferSelect
      }

      if (row.status === "stopped") {
        return c.json(
          { simulation: serializeSimulation(row), stopped: true },
          200
        )
      }
      if (row.status === "completed" || row.status === "failed") {
        return c.json({ error: "already_finished" as const }, 409)
      }

      const body = c.req.valid("json")
      const nextStatus = body.status ?? row.status
      let resultJson = row.resultJson
      const pendingScenario = readPendingScenario(row.resultJson)
      const errors = body.errors ?? JSON.parse(row.errorsJson || "[]")
      const diagnostics =
        body.diagnostics ?? JSON.parse(row.diagnosticsJson || "[]")
      const terminal =
        nextStatus === "completed" ||
        nextStatus === "failed" ||
        nextStatus === "stopped"

      if (terminal && !body.result) {
        const result = await buildSimulationResult(
          db,
          row.siteId,
          row.id,
          row.scenarioId,
          Array.isArray(errors) ? errors.map(String) : [],
          Array.isArray(diagnostics) ? diagnostics : []
        )
        resultJson = JSON.stringify(
          pendingScenario ? { ...result, scenario: pendingScenario } : result
        )
      } else if (body.result) {
        resultJson = JSON.stringify(
          pendingScenario
            ? { ...body.result, scenario: pendingScenario }
            : body.result
        )
      }

      await db
        .update(siteSimulation)
        .set({
          status: nextStatus,
          currentAction: body.currentAction ?? row.currentAction,
          pagesVisited: body.pagesVisited
            ? JSON.stringify(body.pagesVisited)
            : row.pagesVisited,
          eventsGenerated:
            body.eventsGenerated !== undefined
              ? body.eventsGenerated
              : row.eventsGenerated,
          errorsJson: body.errors
            ? JSON.stringify(body.errors)
            : row.errorsJson,
          diagnosticsJson: body.diagnostics
            ? JSON.stringify(body.diagnostics)
            : row.diagnosticsJson,
          resultJson,
          completedAt: terminal ? Date.now() : row.completedAt,
          startedAt: row.startedAt ?? Date.now(),
          runnerTokenHash: terminal ? null : row.runnerTokenHash,
        })
        .where(eq(siteSimulation.id, row.id))

      const [updated] = await db
        .select()
        .from(siteSimulation)
        .where(eq(siteSimulation.id, row.id))
        .limit(1)

      return c.json(
        {
          simulation: serializeSimulation(updated!),
          stopped: updated?.status === "stopped",
        },
        200
      )
    }
  )
