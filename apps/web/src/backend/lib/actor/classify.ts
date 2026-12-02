import {
  genericAutomationPattern,
  matchProviderSignature,
} from "./registry"
import type {
  ActorClassification,
  ActorDetector,
  ActorType,
  ClassificationInput,
} from "./types"

const clampConfidence = (value: number) =>
  Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))

function classification(
  partial: Omit<ActorClassification, "confidence" | "verified"> & {
    confidence: number
    verified?: boolean
  }
): ActorClassification {
  return {
    type: partial.type,
    provider: partial.provider,
    confidence: clampConfidence(partial.confidence),
    method: partial.method,
    verified: partial.verified ?? false,
    evidence: partial.evidence,
  }
}

const verifiedDetector: ActorDetector = {
  id: "verified",
  detect: (input) => {
    const result = input.verification
    if (!result?.passed) return null
    const type: ActorType =
      matchProviderSignature(input.userAgent)?.actorType ?? "crawler"
    return classification({
      type,
      provider: result.provider,
      confidence: 1,
      method: "verified",
      verified: true,
      evidence: [
        `verification:${result.method}`,
        ...(result.detail ? [`detail:${result.detail}`] : []),
      ],
    })
  },
}

const userAgentSignatureDetector: ActorDetector = {
  id: "user_agent_signature",
  detect: (input) => {
    const userAgent = input.userAgent.trim()
    if (!userAgent) return null

    const signature = matchProviderSignature(userAgent)
    if (!signature) return null

    return classification({
      type: signature.actorType,
      provider: signature.provider,
      confidence: 0.85,
      method: "user_agent",
      evidence: [`signature:${signature.id}`, `purpose:${signature.purpose}`],
    })
  },
}

const selfReportedDetector: ActorDetector = {
  id: "self_reported",
  detect: (input) => {
    const reported = input.selfReported
    if (!reported?.type) return null
    return classification({
      type: reported.type,
      provider: reported.provider,
      confidence: 0.55,
      method: "self_reported",
      verified: false,
      evidence: [
        "self_reported",
        ...(reported.claims ?? []).map((claim) => `claim:${claim}`),
      ],
    })
  },
}

const userAgentAutomationDetector: ActorDetector = {
  id: "user_agent_automation",
  detect: (input) => {
    const userAgent = input.userAgent.trim()
    if (!userAgent) {
      return classification({
        type: "bot",
        confidence: 0.7,
        method: "user_agent",
        evidence: ["empty_user_agent"],
      })
    }

    if (!genericAutomationPattern.test(userAgent)) return null

    return classification({
      type: "bot",
      confidence: 0.75,
      method: "user_agent",
      evidence: ["generic_automation_ua"],
    })
  },
}

const behavioralDetector: ActorDetector = {
  id: "behavioral",
  detect: (input) => {
    const hints = input.behavioral?.hints
    if (!hints || hints.length === 0) return null
    return classification({
      type: "unknown",
      confidence: 0.4,
      method: "behavioral",
      evidence: hints.map((hint) => `behavior:${hint}`),
    })
  },
}

export const actorDetectors: ActorDetector[] = [
  verifiedDetector,
  userAgentSignatureDetector,
  selfReportedDetector,
  userAgentAutomationDetector,
  behavioralDetector,
]

export function classifyActor(
  input: ClassificationInput,
  detectors: ActorDetector[] = actorDetectors
): ActorClassification {
  for (const detector of detectors) {
    const result = detector.detect(input)
    if (result) return result
  }

  return classification({
    type: "human",
    confidence: 0.5,
    method: "unknown",
    evidence: ["no_automation_signals"],
  })
}

export function isHumanActor(type: ActorType): boolean {
  return type === "human"
}

export function isAutomatedActor(type: ActorType): boolean {
  return type !== "human"
}
