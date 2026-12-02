import { matchProviderSignature, signatureById } from "./registry"
import type { VerificationResult } from "./types"

export type VerificationSupport = {
  provider: string
  signatureId?: string
  ipRanges: boolean
  reverseDns: boolean
  forwardDns: boolean
}

export function verificationSupportForUserAgent(
  userAgent: string
): VerificationSupport | null {
  const signature = matchProviderSignature(userAgent)
  if (!signature?.verificationSupported) return null
  return {
    provider: signature.provider,
    signatureId: signature.id,
    ipRanges: true,
    reverseDns: true,
    forwardDns: true,
  }
}

export function verificationSupportForSignature(
  signatureId: string
): VerificationSupport | null {
  const signature = signatureById(signatureId)
  if (!signature?.verificationSupported) return null
  return {
    provider: signature.provider,
    signatureId: signature.id,
    ipRanges: true,
    reverseDns: true,
    forwardDns: true,
  }
}

export type PendingVerification = {
  kind: "ip_range" | "reverse_dns" | "forward_dns"
  provider: string
  ip?: string
  hostname?: string
}

export async function verifyActorIdentity(
  _pending: PendingVerification
): Promise<VerificationResult> {
  // Network verification stays off the synchronous collect path.
  return {
    provider: _pending.provider,
    passed: false,
    method: _pending.kind,
    detail: "not_implemented",
  }
}
