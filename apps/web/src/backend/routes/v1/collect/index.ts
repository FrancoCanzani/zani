import { Hono } from "hono"
import { cors } from "hono/cors"

import type { AppEnv } from "../../../types"

import { logs } from "./logs"
import { post } from "./post"
import { server } from "./server"

export const collect = new Hono<AppEnv>()
  .use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["POST"],
      allowHeaders: [
        "content-type",
        "authorization",
        "x-write-key",
        "x-server-key",
      ],
    })
  )
  .route("/logs", logs)
  .route("/server", server)
  .route("/", post)
