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
import { serializeSimulation } from "../sites/lib/simulations/serialize"

export const playground = new Hono<AppEnv>()
  .get("/simulations/:simulationId/runner", async (c) => {
    if (!playgroundEnabled(c.env)) {
      return c.json({ error: "not_found" as const }, 404)
    }

    const token = c.req.header("x-runner-token")?.trim()
    if (!token) {
      return c.json({ error: "unauthorized" as const }, 401)
    }

    const db = createDb(c.env)
    const [row] = await db
      .select()
      .from(siteSimulation)
      .where(eq(siteSimulation.id, c.req.param("simulationId")))
      .limit(1)
    if (!row?.runnerTokenHash) {
      return c.json({ error: "not_found" as const }, 404)
    }
    if ((await sha256Hex(token)) !== row.runnerTokenHash) {
      return c.json({ error: "unauthorized" as const }, 401)
    }

    const [matched] = await db
      .select()
      .from(site)
      .where(eq(site.id, row.siteId))
      .limit(1)
    if (!matched) {
      return c.json({ error: "not_found" as const }, 404)
    }

    const scenario = scenarioById(row.scenarioId)
    if (!scenario) {
      return c.json({ error: "unknown_scenario" as const }, 400)
    }

    if (row.status === "queued") {
      await db
        .update(siteSimulation)
        .set({
          status: "running",
          startedAt: Date.now(),
          currentAction: "runner_claimed",
        })
        .where(eq(siteSimulation.id, row.id))
      row.status = "running"
      row.currentAction = "runner_claimed"
      row.startedAt = Date.now()
    }

    return c.json(
      {
        simulation: serializeSimulation(row),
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
      if (!playgroundEnabled(c.env)) {
        return c.json({ error: "not_found" as const }, 404)
      }

      const token = c.req.header("x-runner-token")?.trim()
      if (!token) {
        return c.json({ error: "unauthorized" as const }, 401)
      }

      const db = createDb(c.env)
      const [row] = await db
        .select()
        .from(siteSimulation)
        .where(eq(siteSimulation.id, c.req.param("simulationId")))
        .limit(1)
      if (!row?.runnerTokenHash) {
        return c.json({ error: "not_found" as const }, 404)
      }
      if ((await sha256Hex(token)) !== row.runnerTokenHash) {
        return c.json({ error: "unauthorized" as const }, 401)
      }
      if (row.status === "stopped") {
        return c.json(
          { simulation: serializeSimulation(row), stopped: true },
          200
        )
      }

      const body = c.req.valid("json")
      const nextStatus = body.status ?? row.status
      let resultJson = row.resultJson
      const errors = body.errors ?? JSON.parse(row.errorsJson || "[]")

      if (
        (nextStatus === "completed" ||
          nextStatus === "failed" ||
          nextStatus === "stopped") &&
        !body.result &&
        !resultJson
      ) {
        const result = await buildSimulationResult(
          db,
          row.siteId,
          row.id,
          row.scenarioId,
          Array.isArray(errors) ? errors.map(String) : []
        )
        resultJson = JSON.stringify(result)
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
          resultJson: body.result ? JSON.stringify(body.result) : resultJson,
          completedAt:
            nextStatus === "completed" ||
            nextStatus === "failed" ||
            nextStatus === "stopped"
              ? Date.now()
              : row.completedAt,
          startedAt: row.startedAt ?? Date.now(),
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
