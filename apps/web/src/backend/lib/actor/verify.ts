import { matchProviderSignature, signatureById } from "./registry"
import { ipInAnyCidr } from "./ip"
import type { ProviderSignature, VerificationResult } from "./types"

export type VerificationSupport = {
  provider: string
  signatureId?: string
  ipRanges: boolean
  reverseDns: boolean
  forwardDns: boolean
  httpMessageSignatures: boolean
}

export type BotAuthHeaders = {
  signature?: string
  signatureInput?: string
  signatureAgent?: string
}

export type PendingVerification = {
  kind: "ip_range" | "reverse_dns" | "forward_dns" | "http_message_signature"
  provider: string
  ip?: string
  hostname?: string
  rangeUrl?: string
  suffixes?: string[]
  headers?: BotAuthHeaders
}

type PrefixCacheEntry = {
  expiresAt: number
  prefixes: string[]
}

const prefixCache = new Map<string, PrefixCacheEntry>()
const prefixTtlMs = 6 * 60 * 60 * 1000

const ipRangeUrlBySignatureId: Record<string, string> = {
  "openai-gptbot": "https://openai.com/gptbot.json",
  "openai-searchbot": "https://openai.com/searchbot.json",
  "openai-chatgpt-user": "https://openai.com/chatgpt-user.json",
  "anthropic-claudebot": "https://claude.com/crawling/bots.json",
  "anthropic-searchbot": "https://claude.com/crawling/bots.json",
  "anthropic-claude-user": "https://claude.com/crawling/bots.json",
  "perplexity-bot": "https://www.perplexity.ai/perplexitybot.json",
  "perplexity-user": "https://www.perplexity.ai/perplexity-user.json",
}

const reverseDnsSuffixesByProvider: Record<string, string[]> = {
  google: [".googlebot.com", ".google.com", ".googleusercontent.com"],
  microsoft: [".search.msn.com"],
  apple: [".applebot.apple.com"],
}

export type VerifyNetwork = {
  fetchPrefixes: (url: string) => Promise<string[] | null>
  reverseLookup: (ip: string) => Promise<string | null>
  forwardLookup: (hostname: string) => Promise<string[]>
}

function supportForSignature(
  signature: ProviderSignature
): VerificationSupport | null {
  if (!signature.verificationSupported) return null
  const hasIpRanges = Boolean(ipRangeUrlBySignatureId[signature.id])
  const hasDns = Boolean(reverseDnsSuffixesByProvider[signature.provider])
  return {
    provider: signature.provider,
    signatureId: signature.id,
    ipRanges: hasIpRanges,
    reverseDns: hasDns,
    forwardDns: hasDns,
    httpMessageSignatures: true,
  }
}

export function verificationSupportForUserAgent(
  userAgent: string
): VerificationSupport | null {
  const signature = matchProviderSignature(userAgent)
  if (!signature) return null
  return supportForSignature(signature)
}

export function verificationSupportForSignature(
  signatureId: string
): VerificationSupport | null {
  const signature = signatureById(signatureId)
  if (!signature) return null
  return supportForSignature(signature)
}

async function defaultFetchPrefixes(url: string): Promise<string[] | null> {
  const cached = prefixCache.get(url)
  if (cached && cached.expiresAt > Date.now()) return cached.prefixes

  try {
    const response = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "zani-verify/1.0" },
      signal: AbortSignal.timeout(2500),
    })
    if (!response.ok) return null
    const data = (await response.json()) as {
      prefixes?: Array<{ ipv4Prefix?: string; ipv6Prefix?: string }>
    }
    const prefixes = (data.prefixes ?? [])
      .map((row) => row.ipv4Prefix ?? row.ipv6Prefix ?? "")
      .filter(Boolean)
    prefixCache.set(url, { prefixes, expiresAt: Date.now() + prefixTtlMs })
    return prefixes
  } catch {
    return null
  }
}

function ptrName(ip: string): string | null {
  if (ip.includes(":")) return null
  const parts = ip.split(".")
  if (parts.length !== 4) return null
  return `${parts[3]}.${parts[2]}.${parts[1]}.${parts[0]}.in-addr.arpa`
}

async function dohJson(
  name: string,
  type: "PTR" | "A" | "AAAA"
): Promise<Array<{ data?: string }> | null> {
  try {
    const url = new URL("https://cloudflare-dns.com/dns-query")
    url.searchParams.set("name", name)
    url.searchParams.set("type", type)
    const response = await fetch(url, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(2000),
    })
    if (!response.ok) return null
    const data = (await response.json()) as {
      Answer?: Array<{ data?: string }>
    }
    return data.Answer ?? []
  } catch {
    return null
  }
}

async function defaultReverseLookup(ip: string): Promise<string | null> {
  const name = ptrName(ip)
  if (!name) return null
  const answers = await dohJson(name, "PTR")
  const raw = answers?.[0]?.data?.replace(/\.$/, "")
  return raw || null
}

async function defaultForwardLookup(hostname: string): Promise<string[]> {
  const [a, aaaa] = await Promise.all([
    dohJson(hostname, "A"),
    dohJson(hostname, "AAAA"),
  ])
  const out: string[] = []
  for (const answer of [...(a ?? []), ...(aaaa ?? [])]) {
    const value = answer.data?.replace(/\.$/, "")
    if (value) out.push(value)
  }
  return out
}

const defaultNetwork: VerifyNetwork = {
  fetchPrefixes: defaultFetchPrefixes,
  reverseLookup: defaultReverseLookup,
  forwardLookup: defaultForwardLookup,
}

function endsWithSuffix(hostname: string, suffixes: string[]): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "")
  return suffixes.some(
    (suffix) => host === suffix.slice(1) || host.endsWith(suffix)
  )
}

export async function verifyIpRange(input: {
  provider: string
  ip: string
  rangeUrl: string
  network?: VerifyNetwork
}): Promise<VerificationResult> {
  const network = input.network ?? defaultNetwork
  if (!input.ip.trim()) {
    return {
      provider: input.provider,
      passed: false,
      method: "ip_range",
      detail: "missing_ip",
    }
  }

  const prefixes = await network.fetchPrefixes(input.rangeUrl)
  if (!prefixes) {
    return {
      provider: input.provider,
      passed: false,
      method: "ip_range",
      detail: "range_fetch_failed",
    }
  }

  const passed = ipInAnyCidr(input.ip, prefixes)
  return {
    provider: input.provider,
    passed,
    method: "ip_range",
    detail: passed ? `matched:${input.rangeUrl}` : "ip_not_in_published_ranges",
  }
}

export async function verifyReverseForwardDns(input: {
  provider: string
  ip: string
  suffixes: string[]
  network?: VerifyNetwork
}): Promise<VerificationResult> {
  const network = input.network ?? defaultNetwork
  if (!input.ip.trim()) {
    return {
      provider: input.provider,
      passed: false,
      method: "reverse_dns",
      detail: "missing_ip",
    }
  }

  const hostname = await network.reverseLookup(input.ip)
  if (!hostname) {
    return {
      provider: input.provider,
      passed: false,
      method: "reverse_dns",
      detail: "ptr_lookup_failed",
    }
  }

  if (!endsWithSuffix(hostname, input.suffixes)) {
    return {
      provider: input.provider,
      passed: false,
      method: "reverse_dns",
      detail: `ptr_suffix_mismatch:${hostname}`,
    }
  }

  const addresses = await network.forwardLookup(hostname)
  if (addresses.length === 0) {
    return {
      provider: input.provider,
      passed: false,
      method: "forward_dns",
      detail: `forward_lookup_failed:${hostname}`,
    }
  }

  const passed = addresses.some((address) => address === input.ip)
  return {
    provider: input.provider,
    passed,
    method: "forward_dns",
    detail: passed
      ? `fcrdns:${hostname}`
      : `forward_ip_mismatch:${hostname}`,
  }
}

export async function verifyHttpMessageSignatures(input: {
  provider: string
  headers: BotAuthHeaders
}): Promise<VerificationResult> {
  // Web Bot Auth / HTTP Message Signatures: structure only until crypto verify lands.
  const present =
    Boolean(input.headers.signature?.trim()) &&
    Boolean(input.headers.signatureInput?.trim())
  return {
    provider: input.provider,
    passed: false,
    method: "http_message_signature",
    detail: present
      ? "http_message_signatures_not_implemented"
      : "signature_headers_incomplete",
  }
}

export async function verifyActorIdentity(
  pending: PendingVerification,
  network: VerifyNetwork = defaultNetwork
): Promise<VerificationResult> {
  switch (pending.kind) {
    case "ip_range": {
      if (!pending.rangeUrl || !pending.ip) {
        return {
          provider: pending.provider,
          passed: false,
          method: "ip_range",
          detail: "missing_ip_or_range_url",
        }
      }
      return verifyIpRange({
        provider: pending.provider,
        ip: pending.ip,
        rangeUrl: pending.rangeUrl,
        network,
      })
    }
    case "reverse_dns":
    case "forward_dns": {
      const suffixes =
        pending.suffixes ??
        reverseDnsSuffixesByProvider[pending.provider] ??
        []
      if (!pending.ip || suffixes.length === 0) {
        return {
          provider: pending.provider,
          passed: false,
          method: pending.kind,
          detail: "missing_ip_or_suffixes",
        }
      }
      return verifyReverseForwardDns({
        provider: pending.provider,
        ip: pending.ip,
        suffixes,
        network,
      })
    }
    case "http_message_signature":
      return verifyHttpMessageSignatures({
        provider: pending.provider,
        headers: pending.headers ?? {},
      })
    default: {
      const exhaustive: never = pending.kind
      return exhaustive
    }
  }
}

export async function resolveActorVerification(input: {
  userAgent: string
  ip?: string
  headers?: BotAuthHeaders
  network?: VerifyNetwork
}): Promise<VerificationResult | undefined> {
  const signature = matchProviderSignature(input.userAgent)
  if (!signature?.verificationSupported) return undefined

  const headers = input.headers
  if (
    headers?.signature?.trim() ||
    headers?.signatureInput?.trim() ||
    headers?.signatureAgent?.trim()
  ) {
    const signatureResult = await verifyHttpMessageSignatures({
      provider: signature.provider,
      headers: headers ?? {},
    })
    // Fail closed for verified: incomplete crypto must not mark verified.
    if (signatureResult.passed) return signatureResult
  }

  const rangeUrl = ipRangeUrlBySignatureId[signature.id]
  if (rangeUrl) {
    return verifyIpRange({
      provider: signature.provider,
      ip: input.ip ?? "",
      rangeUrl,
      network: input.network,
    })
  }

  const suffixes = reverseDnsSuffixesByProvider[signature.provider]
  if (suffixes) {
    return verifyReverseForwardDns({
      provider: signature.provider,
      ip: input.ip ?? "",
      suffixes,
      network: input.network,
    })
  }

  return {
    provider: signature.provider,
    passed: false,
    method: "ip_range",
    detail: "no_verification_method_configured",
  }
}

export function clearPrefixCache() {
  prefixCache.clear()
}
