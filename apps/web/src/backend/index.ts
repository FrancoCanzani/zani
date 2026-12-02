import { Hono } from "hono"

import { api } from "./api"
import { createAuth } from "./lib/auth"
import { AUTH_BASE_PATH } from "./lib/paths"
import {
  isPlaygroundDemoPath,
  servePlaygroundDemo,
} from "./routes/playground-demo"
import { scriptResponse } from "./routes/script"
import type { AppEnv } from "./types"

const worker = new Hono<AppEnv>()

worker.get("/script.js", () => scriptResponse())

worker.on(["GET", "POST"], `${AUTH_BASE_PATH}/*`, (c) => {
  return createAuth(c.env, c.executionCtx).handler(c.req.raw)
})

worker.route("/", api)

worker.all("/__playground__/demo", (c) =>
  servePlaygroundDemo(c.req.raw, c.env.ASSETS)
)
worker.all("/__playground__/demo/*", (c) =>
  servePlaygroundDemo(c.req.raw, c.env.ASSETS)
)

worker.notFound(async (c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "not_found" as const }, 404)
  }
  if (isPlaygroundDemoPath(c.req.path)) {
    return servePlaygroundDemo(c.req.raw, c.env.ASSETS)
  }
  return c.env.ASSETS.fetch(c.req.raw)
})

export default worker
