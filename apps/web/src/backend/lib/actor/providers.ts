import { providerSignatures } from "./registry"
import { actorTypes, type ActorType, type SelfReportedActor } from "./types"

const knownProviderSet = new Set(
  providerSignatures.map((signature) => signature.provider)
)

export function knownProviders(): string[] {
  return [...knownProviderSet].sort()
}

export function isKnownProvider(provider: string): boolean {
  return knownProviderSet.has(provider.trim().toLowerCase())
}

export function sanitizeSelfReportedActor(input: {
  type?: string
  provider?: string
  claims?: string[]
}): SelfReportedActor | undefined {
  const type = actorTypes.find((value) => value === input.type)
  if (!type) return undefined

  const rawProvider = input.provider?.trim().toLowerCase() ?? ""
  // Playground labels use simulated:* and must stay self-reported, never "known".
  const provider =
    rawProvider &&
    (isKnownProvider(rawProvider) || rawProvider.startsWith("simulated:"))
      ? rawProvider.slice(0, 64)
      : undefined

  const claims = (input.claims ?? [])
    .map((claim) => claim.trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, 8)

  return {
    type: type as ActorType,
    provider,
    claims: claims.length > 0 ? claims : undefined,
  }
}
