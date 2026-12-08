import { describe, expect, test } from "bun:test"

import { classifyActor } from "./classify"

describe("classifyActor", () => {
  test("defaults to human without automation signals", () => {
    const result = classifyActor({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    })
    expect(result.type).toBe("human")
    expect(result.verified).toBe(false)
    expect(result.method).toBe("unknown")
  })

  test("classifies GPTBot as openai crawler", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2)",
    })
    expect(result.type).toBe("crawler")
    expect(result.provider).toBe("openai")
    expect(result.method).toBe("user_agent")
    expect(result.verified).toBe(false)
    expect(result.confidence).toBeGreaterThan(0.8)
    expect(result.evidence).toContain("signature:openai-gptbot")
  })

  test("classifies ChatGPT-User as openai agent, not crawler", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ChatGPT-User/1.0)",
    })
    expect(result.type).toBe("agent")
    expect(result.provider).toBe("openai")
    expect(result.evidence).toContain("signature:openai-chatgpt-user")
    expect(result.evidence).toContain("purpose:user_retrieval")
  })

  test("classifies OAI-SearchBot as search crawler", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 (compatible; OAI-SearchBot/1.0)",
    })
    expect(result.type).toBe("crawler")
    expect(result.provider).toBe("openai")
    expect(result.evidence).toContain("signature:openai-searchbot")
  })

  test("classifies ClaudeBot as anthropic crawler", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 ClaudeBot/1.0",
    })
    expect(result.type).toBe("crawler")
    expect(result.provider).toBe("anthropic")
  })

  test("classifies Claude-User as anthropic agent", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 Claude-User/1.0",
    })
    expect(result.type).toBe("agent")
    expect(result.provider).toBe("anthropic")
  })

  test("classifies Claude-SearchBot as anthropic crawler", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 Claude-SearchBot/1.0",
    })
    expect(result.type).toBe("crawler")
    expect(result.provider).toBe("anthropic")
  })

  test("classifies PerplexityBot as perplexity crawler", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 PerplexityBot/1.0",
    })
    expect(result.type).toBe("crawler")
    expect(result.provider).toBe("perplexity")
  })

  test("classifies Perplexity-User as perplexity agent", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 (compatible; Perplexity-User/1.0)",
    })
    expect(result.type).toBe("agent")
    expect(result.provider).toBe("perplexity")
    expect(result.evidence).toContain("purpose:user_retrieval")
  })

  test("classifies OAI-Operator as openai agent", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 (compatible; OAI-Operator/1.0)",
    })
    expect(result.type).toBe("agent")
    expect(result.provider).toBe("openai")
    expect(result.evidence).toContain("purpose:user_retrieval")
  })

  test("classifies Google-Extended as google training crawler", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 (compatible; Google-Extended/1.0)",
    })
    expect(result.type).toBe("crawler")
    expect(result.provider).toBe("google")
    expect(result.evidence).toContain("purpose:training_crawl")
  })

  test("classifies Meta-ExternalAgent as meta training crawler", () => {
    const result = classifyActor({
      userAgent: "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
    })
    expect(result.type).toBe("crawler")
    expect(result.provider).toBe("meta")
    expect(result.evidence).toContain("purpose:training_crawl")
  })

  test("classifies curl as generic bot", () => {
    const result = classifyActor({ userAgent: "curl/8.4.0" })
    expect(result.type).toBe("bot")
    expect(result.provider).toBeUndefined()
    expect(result.evidence).toContain("generic_automation_ua")
  })

  test("empty user agent is bot, not human", () => {
    const result = classifyActor({ userAgent: "" })
    expect(result.type).toBe("bot")
    expect(result.evidence).toContain("empty_user_agent")
  })

  test("self-reported identity is not verified", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0",
      selfReported: { type: "agent", provider: "acme", claims: ["token"] },
    })
    expect(result.type).toBe("agent")
    expect(result.method).toBe("self_reported")
    expect(result.verified).toBe(false)
    expect(result.provider).toBe("acme")
  })

  test("self-reported agent wins over empty ingest UA", () => {
    const result = classifyActor({
      userAgent: "",
      selfReported: { type: "agent", provider: "openai", claims: ["agent:research"] },
    })
    expect(result.type).toBe("agent")
    expect(result.method).toBe("self_reported")
    expect(result.provider).toBe("openai")
  })

  test("known crawler UA outranks self-reported human claim", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 GPTBot/1.0",
      selfReported: { type: "human" },
    })
    expect(result.type).toBe("crawler")
    expect(result.method).toBe("user_agent")
  })

  test("verified result outranks user-agent", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 GPTBot/1.0",
      verification: {
        provider: "openai",
        passed: true,
        method: "reverse_dns",
      },
    })
    expect(result.method).toBe("verified")
    expect(result.verified).toBe(true)
    expect(result.confidence).toBe(1)
    expect(result.type).toBe("crawler")
  })

  test("does not treat headless chrome tooling as an AI agent", () => {
    const result = classifyActor({
      userAgent: "Mozilla/5.0 HeadlessChrome/120.0.0.0 Safari/537.36",
    })
    expect(result.type).toBe("bot")
    expect(result.type).not.toBe("agent")
  })

  test("classifies newly added AI agents and crawlers", () => {
    const mistral = classifyActor({ userAgent: "MistralAI-User/1.0" })
    expect(mistral.type).toBe("agent")
    expect(mistral.provider).toBe("mistral")
    expect(mistral.evidence).toContain("purpose:user_retrieval")

    const duckAssist = classifyActor({ userAgent: "DuckAssistBot/1.0" })
    expect(duckAssist.type).toBe("agent")
    expect(duckAssist.provider).toBe("duckduckgo")
    expect(duckAssist.evidence).toContain("purpose:user_retrieval")

    const vertex = classifyActor({ userAgent: "Google-CloudVertexBot" })
    expect(vertex.type).toBe("crawler")
    expect(vertex.provider).toBe("google")

    const appleExtended = classifyActor({ userAgent: "Applebot-Extended/1.0" })
    expect(appleExtended.type).toBe("crawler")
    expect(appleExtended.provider).toBe("apple")
    expect(appleExtended.evidence).toContain("purpose:training_crawl")

    const amazonUser = classifyActor({ userAgent: "Amzn-User/1.0" })
    expect(amazonUser.type).toBe("agent")
    expect(amazonUser.provider).toBe("amazon")

    const xai = classifyActor({ userAgent: "xAI-SearchBot/1.0" })
    expect(xai.type).toBe("crawler")
    expect(xai.provider).toBe("xai")
    expect(xai.evidence).toContain("purpose:search_index")

    const ccbot = classifyActor({ userAgent: "CCBot/2.0" })
    expect(ccbot.type).toBe("crawler")
    expect(ccbot.provider).toBe("commoncrawl")
  })
})
