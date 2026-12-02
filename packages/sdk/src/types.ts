import type {
  ActorRef,
  ClientIdentity,
  CollectEventPayload,
  EventPropValue,
  FirstTouchSnapshot,
  TouchPoint,
} from "@zani-analytics/shared"

export type PropMap = Record<string, EventPropValue>

export type ZaniClientOptions = {
  writeKey: string
  collectUrl: string | URL
  identifyUrl?: string | URL
  autoPageviews?: boolean
}

export type IdentifyTraits = {
  email?: string
  [key: string]: EventPropValue | undefined
}

export type AgentIdentifyInput = {
  provider?: string
  runtime?: string
  agent?: string
  taskId?: string
}

export type ZaniPublicApi = {
  track: (name: string, props?: PropMap) => void
  identify: (
    userId: string | (ClientIdentity & PropMap),
    traits?: IdentifyTraits
  ) => void
  agent: {
    identify: (input: AgentIdentifyInput) => void
  }
}

export type {
  ActorRef,
  ClientIdentity,
  CollectEventPayload,
  FirstTouchSnapshot,
  TouchPoint,
}
