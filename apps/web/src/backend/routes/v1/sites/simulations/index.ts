import { Hono } from "hono"

import type { AppEnv } from "../../../../types"

import { get } from "./get"
import { post } from "./post"

export const simulations = new Hono<AppEnv>()
  .route("/", get)
  .route("/", post)
