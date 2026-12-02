import { zValidator } from "@hono/zod-validator"
import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import { siteSimulation } from "../../../../db/schema"
import { createDb } from "../../../../lib/db"
import { newId, randomToken, sha256Hex } from "../../../../lib/utils"
import { requireSession } from "../../../../middleware/session"
import { requireWorkspaceMember } from "../../../../middleware/workspace"
import type { AppEnv } from "../../../../types"
import { workspaceFromContext } from "../../workspaces/lib/context"
import { loadSite } from "../lib/load"
import { rejectUnlessPlayground } from "../lib/simulations/dev-only"
import {
  executeWorkerSimulation,
  loadRunnableScenario,
} from "../lib/simulations/execute"
import { createSimulationBodySchema } from "../lib/simulations/schema"
import { serializeSimulation } from "../lib/simulations/serialize"

export const post = new Hono<AppEnv>()
  .post(
    "/",
    requireSession,
    requireWorkspaceMember,
    zValidator("json", createSimulationBodySchema),
    async (c) => {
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
      if (matched.revokedAt !== null) {
        return c.json({ error: "revoked" as const }, 409)
      }

      const body = c.req.valid("json")
      const scenario = await loadRunnableScenario(body.scenarioId)
      if (!scenario) {
        return c.json({ error: "unknown_scenario" as const }, 400)
      }

      const needsRunner =
        scenario.mode === "human" || scenario.mode === "browser_agent"
      const runnerToken = needsRunner ? randomToken() : null
      const id = newId()
      const now = Date.now()
      const baseUrl = body.baseUrl?.trim() || `https://${matched.domain}`

      await db.insert(siteSimulation).values({
        id,
        siteId: matched.id,
        mode: scenario.mode,
        scenarioId: scenario.id,
        runs: body.runs,
        speedMs: body.speedMs,
        status: "queued",
        currentAction: needsRunner ? "waiting_for_runner" : "queued",
        pagesVisited: "[]",
        eventsGenerated: 0,
        errorsJson: "[]",
        resultJson: "",
        runnerTokenHash: runnerToken ? await sha256Hex(runnerToken) : null,
        startedAt: null,
        completedAt: null,
        createdAt: now,
      })

      const [row] = await db
        .select()
        .from(siteSimulation)
        .where(eq(siteSimulation.id, id))
        .limit(1)

      if (!needsRunner && row) {
        c.executionCtx.waitUntil(
          executeWorkerSimulation(
            db,
            c.env,
            matched,
            row,
            scenario,
            baseUrl.startsWith("http")
              ? baseUrl
              : `https://${matched.domain}`
          ).catch((error: unknown) => {
            console.error("playground simulation failed", error)
          })
        )
      }

      return c.json(
        {
          simulation: serializeSimulation(row!, {
            runnerToken: runnerToken ?? undefined,
          }),
          baseUrl: baseUrl.startsWith("http")
            ? baseUrl
            : `https://${matched.domain}`,
        },
        201
      )
    }
  )
  .post(
    "/:simulationId/stop",
    requireSession,
    requireWorkspaceMember,
    async (c) => {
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
      if (row.status === "completed" || row.status === "failed") {
        return c.json({ simulation: serializeSimulation(row) }, 200)
      }

      await db
        .update(siteSimulation)
        .set({
          status: "stopped",
          currentAction: "stopped",
          completedAt: Date.now(),
        })
        .where(eq(siteSimulation.id, row.id))

      const [updated] = await db
        .select()
        .from(siteSimulation)
        .where(eq(siteSimulation.id, row.id))
        .limit(1)

      return c.json({ simulation: serializeSimulation(updated!) }, 200)
    }
  )
