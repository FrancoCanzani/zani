import { Hono } from "hono"

import type { AppEnv } from "../../types"

import { collect } from "./collect"
import { health } from "./health"
import { identify } from "./identify"
import { invites } from "./invites"
import { playground } from "./playground"
import { recordings } from "./recordings"
import { stripeOauth } from "./stripe-oauth"
import { stripeWebhooks } from "./stripe-webhooks"
import { workspaces } from "./workspaces"

export const v1 = new Hono<AppEnv>()
  .route("/health", health)
  .route("/collect", collect)
  .route("/identify", identify)
  .route("/recordings", recordings)
  .route("/stripe-oauth", stripeOauth)
  .route("/stripe-webhooks", stripeWebhooks)
  .route("/workspaces", workspaces)
  .route("/invites", invites)
  .route("/playground", playground)
