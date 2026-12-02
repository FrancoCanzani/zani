import type { Context } from "hono"

import type { AppEnv } from "../../../../../types"

export function playgroundEnabled(env: Env) {
  return env.ENVIRONMENT === "development"
}

export function rejectUnlessPlayground(c: Context<AppEnv>) {
  if (playgroundEnabled(c.env)) return null
  return c.json({ error: "not_found" as const }, 404)
}
