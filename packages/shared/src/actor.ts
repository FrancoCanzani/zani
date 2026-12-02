export const actorTypes = [
  "human",
  "agent",
  "crawler",
  "bot",
  "unknown",
] as const

export type ActorType = (typeof actorTypes)[number]

export const classificationMethods = [
  "verified",
  "user_agent",
  "behavioral",
  "self_reported",
  "unknown",
] as const

export type ClassificationMethod = (typeof classificationMethods)[number]

export type ActorPurpose =
  | "training_crawl"
  | "search_index"
  | "user_retrieval"
  | "social_preview"
  | "monitoring"
  | "seo_crawl"
  | "script"
  | "generic"

export type ActorRef = {
  type?: ActorType
  provider?: string
  agent?: string
  runtime?: string
  taskId?: string
}

export type ActorClassification = {
  type: ActorType
  provider?: string
  confidence: number
  method: ClassificationMethod
  verified: boolean
  evidence: string[]
}
