import type {
  ActorClassification,
  ActorPurpose,
  ActorType,
} from "@zani-analytics/shared"

export type {
  ActorClassification,
  ActorPurpose,
  ActorType,
  ClassificationMethod,
} from "@zani-analytics/shared"
export { actorTypes, classificationMethods } from "@zani-analytics/shared"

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
  method:
    | "ip_range"
    | "reverse_dns"
    | "forward_dns"
    | "http_message_signature"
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
