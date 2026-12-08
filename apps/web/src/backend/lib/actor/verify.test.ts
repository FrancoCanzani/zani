import { describe, expect, test } from "bun:test"

import { classifyActor } from "./classify"
import {
  resolveActorVerification,
  verifyHttpMessageSignatures,
  verifyIpRange,
  verifyReverseForwardDns,
  type VerifyNetwork,
} from "./verify"

const gptbotUa =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2)"
const googlebotUa =
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"

function mockNetwork(overrides: Partial<VerifyNetwork> = {}): VerifyNetwork {
  return {
    fetchPrefixes: async () => ["20.171.206.0/24", "52.230.152.0/24"],
    reverseLookup: async () => "crawl-66-249-66-1.googlebot.com",
    forwardLookup: async () => ["66.249.66.1"],
    ...overrides,
  }
}

describe("verifyIpRange", () => {
  test("passes when IP is in published ranges", async () => {
    const result = await verifyIpRange({
      provider: "openai",
      ip: "20.171.206.5",
      rangeUrl: "https://openai.com/gptbot.json",
      network: mockNetwork(),
    })
    expect(result.passed).toBe(true)
    expect(result.method).toBe("ip_range")
    expect(result.provider).toBe("openai")
  })

  test("fails closed when IP is outside ranges", async () => {
    const result = await verifyIpRange({
      provider: "openai",
      ip: "203.0.113.9",
      rangeUrl: "https://openai.com/gptbot.json",
      network: mockNetwork(),
    })
    expect(result.passed).toBe(false)
    expect(result.detail).toBe("ip_not_in_published_ranges")
  })

  test("fails closed when IP is missing", async () => {
    const result = await verifyIpRange({
      provider: "openai",
      ip: "",
      rangeUrl: "https://openai.com/gptbot.json",
      network: mockNetwork(),
    })
    expect(result.passed).toBe(false)
    expect(result.detail).toBe("missing_ip")
  })

  test("fails closed when range fetch fails", async () => {
    const result = await verifyIpRange({
      provider: "openai",
      ip: "20.171.206.5",
      rangeUrl: "https://openai.com/gptbot.json",
      network: mockNetwork({ fetchPrefixes: async () => null }),
    })
    expect(result.passed).toBe(false)
    expect(result.detail).toBe("range_fetch_failed")
  })
})

describe("verifyReverseForwardDns", () => {
  test("passes forward-confirmed reverse DNS", async () => {
    const result = await verifyReverseForwardDns({
      provider: "google",
      ip: "66.249.66.1",
      suffixes: [".googlebot.com", ".google.com"],
      network: mockNetwork(),
    })
    expect(result.passed).toBe(true)
    expect(result.method).toBe("forward_dns")
  })

  test("rejects spoofed PTR suffix", async () => {
    const result = await verifyReverseForwardDns({
      provider: "google",
      ip: "203.0.113.9",
      suffixes: [".googlebot.com"],
      network: mockNetwork({
        reverseLookup: async () => "evil.example.com",
        forwardLookup: async () => ["203.0.113.9"],
      }),
    })
    expect(result.passed).toBe(false)
    expect(result.detail).toContain("ptr_suffix_mismatch")
  })

  test("rejects forward IP mismatch", async () => {
    const result = await verifyReverseForwardDns({
      provider: "google",
      ip: "66.249.66.1",
      suffixes: [".googlebot.com"],
      network: mockNetwork({
        forwardLookup: async () => ["1.2.3.4"],
      }),
    })
    expect(result.passed).toBe(false)
    expect(result.detail).toContain("forward_ip_mismatch")
  })
})

describe("verifyHttpMessageSignatures", () => {
  test("never marks verified while crypto is unimplemented", async () => {
    const result = await verifyHttpMessageSignatures({
      provider: "openai",
      headers: {
        signature: "sig1=:abc:",
        signatureInput: 'sig1=("@authority")',
        signatureAgent: "https://openai.com/.well-known/http-message-signatures-directory",
      },
    })
    expect(result.passed).toBe(false)
    expect(result.method).toBe("http_message_signature")
    expect(result.detail).toBe("http_message_signatures_not_implemented")
  })
})

describe("resolveActorVerification + classify", () => {
  test("known UA + passing verify → verified classification", async () => {
    const verification = await resolveActorVerification({
      userAgent: gptbotUa,
      ip: "20.171.206.5",
      network: mockNetwork(),
    })
    expect(verification?.passed).toBe(true)

    const actor = classifyActor({
      userAgent: gptbotUa,
      verification,
    })
    expect(actor.method).toBe("verified")
    expect(actor.verified).toBe(true)
    expect(actor.type).toBe("crawler")
    expect(actor.provider).toBe("openai")
  })

  test("known UA + failing verify → UA classification, not verified", async () => {
    const verification = await resolveActorVerification({
      userAgent: gptbotUa,
      ip: "203.0.113.9",
      network: mockNetwork(),
    })
    expect(verification?.passed).toBe(false)

    const actor = classifyActor({
      userAgent: gptbotUa,
      verification,
    })
    expect(actor.method).toBe("user_agent")
    expect(actor.verified).toBe(false)
    expect(actor.type).toBe("crawler")
    expect(actor.provider).toBe("openai")
  })

  test("unknown UA skips verification and stays human heuristics", async () => {
    const verification = await resolveActorVerification({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      ip: "20.171.206.5",
      network: mockNetwork(),
    })
    expect(verification).toBeUndefined()

    const actor = classifyActor({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      verification,
    })
    expect(actor.type).toBe("human")
    expect(actor.verified).toBe(false)
  })

  test("googlebot uses reverse-forward DNS path", async () => {
    const verification = await resolveActorVerification({
      userAgent: googlebotUa,
      ip: "66.249.66.1",
      network: mockNetwork(),
    })
    expect(verification?.passed).toBe(true)
    expect(verification?.method).toBe("forward_dns")
  })

  test("signature headers alone do not mark verified", async () => {
    const verification = await resolveActorVerification({
      userAgent: gptbotUa,
      ip: "203.0.113.9",
      headers: {
        signature: "sig1=:abc:",
        signatureInput: 'sig1=("@authority")',
      },
      network: mockNetwork(),
    })
    expect(verification?.passed).toBe(false)
    expect(verification?.method).toBe("ip_range")
  })

  test("perplexity-user verifies against published IP range JSON", async () => {
    let requestedUrl = ""
    const verification = await resolveActorVerification({
      userAgent: "Mozilla/5.0 (compatible; Perplexity-User/1.0)",
      ip: "20.171.206.5",
      network: mockNetwork({
        fetchPrefixes: async (url) => {
          requestedUrl = url
          return ["20.171.206.0/24"]
        },
      }),
    })
    expect(requestedUrl).toBe("https://www.perplexity.ai/perplexity-user.json")
    expect(verification?.passed).toBe(true)
    expect(verification?.method).toBe("ip_range")
  })
})
