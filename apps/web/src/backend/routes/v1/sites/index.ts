import { Hono } from "hono"

import type { AppEnv } from "../../../types"
import { activity } from "../activity"
import { revenue } from "../revenue"
import { stripe } from "../stripe"

import { remove } from "./delete"
import { get } from "./get"
import { heatmaps } from "./heatmaps"
import { patch } from "./patch"
import { post } from "./post"
import { siteRecordings } from "./recordings"
import { simulations } from "./simulations"

export const sites = new Hono<AppEnv>()
  .route("/", get)
  .route("/", post)
  .route("/", patch)
  .route("/", remove)
  .route("/:siteId/stripe", stripe)
  .route("/:siteId/revenue", revenue)
  .route("/:siteId/activity", activity)
  .route("/:siteId/simulations", simulations)
  .route("/:siteId/recordings", siteRecordings)
  .route("/:siteId/heatmaps", heatmaps)
