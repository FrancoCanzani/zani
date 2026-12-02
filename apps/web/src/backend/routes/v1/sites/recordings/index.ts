import { Hono } from "hono"

import type { AppEnv } from "../../../../types"

import { remove } from "./delete"
import { get } from "./get"

export const siteRecordings = new Hono<AppEnv>()
  .route("/", get)
  .route("/", remove)
