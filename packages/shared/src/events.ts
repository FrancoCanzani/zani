import type { ActorRef, ActorType } from "./actor"

export const ingestChannels = ["browser", "server"] as const
export type IngestChannel = (typeof ingestChannels)[number]

export type EventPropValue = string | number | boolean | null

export type AnalyticsEventName =
  | "pageview"
  | "identify"
  | "agent_identify"
  | (string & {})

export type CollectEventPayload = {
  eventId?: string
  name?: AnalyticsEventName
  path: string
  referrer?: string
  screen?: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
  utmTerm?: string
  props?: Record<string, EventPropValue>
  anonymousId?: string
  sessionId?: string
  userId?: string
  email?: string
  firstPath?: string
  firstReferrer?: string
  firstUtmSource?: string
  firstUtmMedium?: string
  firstUtmCampaign?: string
  firstUtmContent?: string
  firstUtmTerm?: string
  actor?: ActorRef
}

export const serverCollectTypes = [
  "page_view",
  "event",
  "agent_identify",
  "crawler",
] as const

export type ServerCollectType = (typeof serverCollectTypes)[number]

export type ServerCollectPayload = {
  type: ServerCollectType
  name?: string
  timestamp?: number
  actor?: ActorRef
  page?: {
    url?: string
    path?: string
    referrer?: string
  }
  request?: {
    userAgent?: string
    ip?: string
  }
  properties?: Record<string, EventPropValue>
  anonymousId?: string
  sessionId?: string
  taskId?: string
}

export type StoredEventActor = {
  actorType: ActorType
  actorProvider: string
  ingestChannel: IngestChannel
}
