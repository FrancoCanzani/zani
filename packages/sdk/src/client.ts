import { createBaseClient } from "./base-client"
import { installRecording } from "./record"
import type { ZaniClientOptions, ZaniPublicApi } from "./types"

export function createClient(options: ZaniClientOptions): ZaniPublicApi {
  return createBaseClient(options, installRecording)
}
