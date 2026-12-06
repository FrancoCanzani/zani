import { zValidator } from "@hono/zod-validator"
import { Hono } from "hono"

import { createDb } from "../../../../lib/db"
import { requireSession } from "../../../../middleware/session"
import { requireWorkspaceMember } from "../../../../middleware/workspace"
import type { AppEnv } from "../../../../types"
import { workspaceFromContext } from "../../workspaces/lib/context"
import { loadSite } from "../lib/load"

import { loadAttentionHeatmap } from "./lib/attention"
import { loadClickHeatmap } from "./lib/clicks"
import { loadHeatmapPages } from "./lib/pages"
import { heatmapPagesQuerySchema, heatmapsQuerySchema } from "./lib/schema"
import { loadScrollHeatmap } from "./lib/scroll"
import { parseHeatmapQuery } from "./lib/shared"

export const get = new Hono<AppEnv>()
  .get(
    "/pages",
    requireSession,
    requireWorkspaceMember,
    zValidator("query", heatmapPagesQuerySchema),
    async (c) => {
      const query = c.req.valid("query")
      const parsed = parseHeatmapQuery(query)
      if (!parsed.ok) return c.json({ error: parsed.message }, 400)

      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId") ?? ""
      )
      if (!matched) return c.json({ error: "not_found" as const }, 404)

      const pages = await loadHeatmapPages(
        db,
        matched.id,
        parsed.range,
        parsed.filters
      )
      return c.json({ pages }, 200)
    }
  )
  .get(
    "/clicks",
    requireSession,
    requireWorkspaceMember,
    zValidator("query", heatmapsQuerySchema),
    async (c) => {
      const query = c.req.valid("query")
      const parsed = parseHeatmapQuery(query)
      if (!parsed.ok) return c.json({ error: parsed.message }, 400)
      if (!parsed.filters.path) {
        return c.json({ error: "path is required" as const }, 400)
      }

      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId") ?? ""
      )
      if (!matched) return c.json({ error: "not_found" as const }, 404)

      const heatmap = await loadClickHeatmap(
        db,
        matched.id,
        parsed.range,
        parsed.filters
      )
      return c.json({ heatmap }, 200)
    }
  )
  .get(
    "/scroll",
    requireSession,
    requireWorkspaceMember,
    zValidator("query", heatmapsQuerySchema),
    async (c) => {
      const query = c.req.valid("query")
      const parsed = parseHeatmapQuery(query)
      if (!parsed.ok) return c.json({ error: parsed.message }, 400)
      if (!parsed.filters.path) {
        return c.json({ error: "path is required" as const }, 400)
      }

      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId") ?? ""
      )
      if (!matched) return c.json({ error: "not_found" as const }, 404)

      const heatmap = await loadScrollHeatmap(
        db,
        matched.id,
        parsed.range,
        parsed.filters
      )
      return c.json({ heatmap }, 200)
    }
  )
  .get(
    "/attention",
    requireSession,
    requireWorkspaceMember,
    zValidator("query", heatmapsQuerySchema),
    async (c) => {
      const query = c.req.valid("query")
      const parsed = parseHeatmapQuery(query)
      if (!parsed.ok) return c.json({ error: parsed.message }, 400)
      if (!parsed.filters.path) {
        return c.json({ error: "path is required" as const }, 400)
      }

      const current = workspaceFromContext(c.var)
      const db = createDb(c.env)
      const matched = await loadSite(
        db,
        current.workspace.id,
        c.req.param("siteId") ?? ""
      )
      if (!matched) return c.json({ error: "not_found" as const }, 404)

      const heatmap = await loadAttentionHeatmap(
        db,
        matched.id,
        parsed.range,
        parsed.filters
      )
      return c.json({ heatmap }, 200)
    }
  )
