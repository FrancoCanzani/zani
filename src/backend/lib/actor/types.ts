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

export type ActorClassification = {
  type: ActorType
  provider?: string
  confidence: number
  method: ClassificationMethod
  verified: boolean
  evidence: string[]
}

export type SelfReportedActor = {
  type?: ActorType
  provider?: string
  claims?: string[]
}

export type BehavioralSignals = {
  hints?: string[]
}

export type VerificationResult = {
  provider: string
  passed: boolean
  method: "ip_range" | "reverse_dns" | "forward_dns"
  detail?: string
}

export type ClassificationInput = {
  userAgent: string
  selfReported?: SelfReportedActor
  behavioral?: BehavioralSignals
  verification?: VerificationResult
}

export type ProviderSignature = {
  id: string
  provider: string
  patterns: RegExp[]
  actorType: Exclude<ActorType, "human" | "unknown">
  purpose: ActorPurpose
  documentationUrl?: string
  verificationSupported: boolean
}

export type ActorDetector = {
  id: string
  detect: (input: ClassificationInput) => ActorClassification | null
}
