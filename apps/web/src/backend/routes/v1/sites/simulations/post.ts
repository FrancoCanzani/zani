import { zValidator } from "@hono/zod-validator"
import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import { siteSimulation } from "../../../../db/schema"
import { createDb } from "../../../../lib/db"
import { sha256Hex } from "../../../../lib/utils"
import { requireSession } from "../../../../middleware/session"
import { requireWorkspaceMember } from "../../../../middleware/workspace"
import type { AppEnv } from "../../../../types"
import { workspaceFromContext } from "../../workspaces/lib/context"
import { loadSite } from "../lib/load"
import { createSimulationRecord } from "../lib/simulations/create"
import { rejectUnlessPlayground } from "../lib/simulations/dev-only"
import { executeBrowserSimulation } from "../lib/simulations/execute-browser"
import {
  executeWorkerSimulation,
  loadRunnableScenario,
} from "../lib/simulations/execute"
import { createSimulationBodySchema } from "../lib/simulations/schema"
import { serializeSimulation } from "../lib/simulations/serialize"
import { DEMO_PREFIX } from "../../../playground-demo"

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

      let writeKey: string | null = null
      if (body.writeKey) {
        const hash = await sha256Hex(body.writeKey)
        if (hash !== matched.writeKeyHash) {
          return c.json({ error: "invalid_write_key" as const }, 400)
        }
        writeKey = body.writeKey
      }

      const requestOrigin = new URL(c.req.url).origin
      const defaultBaseUrl = `${requestOrigin}${DEMO_PREFIX}`
      const created = await createSimulationRecord(db, matched, {
        scenario,
        runs: body.runs,
        speedMs: body.speedMs,
        baseUrl: body.baseUrl?.trim() || defaultBaseUrl,
        preferLocalRunner: body.preferLocalRunner,
      })

      if (!created.needsRunner && created.isBrowserMode) {
        c.executionCtx.waitUntil(
          executeBrowserSimulation(
            db,
            c.env,
            matched,
            created.row,
            scenario,
            {
              baseUrl: created.baseUrl,
              apiOrigin: requestOrigin,
              writeKey,
            }
          ).catch((error: unknown) => {
            console.error("playground browser simulation failed", error)
          })
        )
      } else if (!created.needsRunner) {
        c.executionCtx.waitUntil(
          executeWorkerSimulation(
            db,
            c.env,
            matched,
            created.row,
            scenario,
            created.baseUrl
          ).catch((error: unknown) => {
            console.error("playground simulation failed", error)
          })
        )
      }

      return c.json(
        {
          simulation: serializeSimulation(created.row, {
            runnerToken: created.runnerToken ?? undefined,
            siteDomain: matched.domain,
          }),
          baseUrl: created.baseUrl,
        },
        201
      )
    }
  )
  .post(
    "/:simulationId/rerun",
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
      if (matched.revokedAt !== null) {
        return c.json({ error: "revoked" as const }, 409)
      }

      const [previous] = await db
        .select()
        .from(siteSimulation)
        .where(
          and(
            eq(siteSimulation.id, c.req.param("simulationId")),
            eq(siteSimulation.siteId, matched.id)
          )
        )
        .limit(1)
      if (!previous) {
        return c.json({ error: "not_found" as const }, 404)
      }

      const scenario = await loadRunnableScenario(previous.scenarioId)
      if (!scenario) {
        return c.json({ error: "unknown_scenario" as const }, 400)
      }

      const requestOrigin = new URL(c.req.url).origin
      const created = await createSimulationRecord(db, matched, {
        scenario,
        runs: previous.runs,
        speedMs: previous.speedMs,
        baseUrl: previous.baseUrl || `${requestOrigin}${DEMO_PREFIX}`,
        preferLocalRunner: false,
      })

      if (created.isBrowserMode) {
        c.executionCtx.waitUntil(
          executeBrowserSimulation(
            db,
            c.env,
            matched,
            created.row,
            scenario,
            {
              baseUrl: created.baseUrl,
              apiOrigin: requestOrigin,
              writeKey: null,
            }
          ).catch((error: unknown) => {
            console.error("playground browser simulation failed", error)
          })
        )
      } else {
        c.executionCtx.waitUntil(
          executeWorkerSimulation(
            db,
            c.env,
            matched,
            created.row,
            scenario,
            created.baseUrl
          ).catch((error: unknown) => {
            console.error("playground simulation failed", error)
          })
        )
      }

      return c.json(
        {
          simulation: serializeSimulation(created.row, {
            runnerToken: created.runnerToken ?? undefined,
            siteDomain: matched.domain,
          }),
          baseUrl: created.baseUrl,
          previousSimulationId: previous.id,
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
      if (
        row.status === "completed" ||
        row.status === "failed" ||
        row.status === "stopped"
      ) {
        return c.json(
          {
            simulation: serializeSimulation(row, {
              siteDomain: matched.domain,
            }),
          },
          200
        )
      }

      await db
        .update(siteSimulation)
        .set({
          status: "stopped",
          currentAction: "stopped",
          completedAt: Date.now(),
          runnerTokenHash: null,
        })
        .where(eq(siteSimulation.id, row.id))

      const [updated] = await db
        .select()
        .from(siteSimulation)
        .where(eq(siteSimulation.id, row.id))
        .limit(1)

      return c.json(
        {
          simulation: serializeSimulation(updated!, {
            siteDomain: matched.domain,
          }),
        },
        200
      )
    }
  )
