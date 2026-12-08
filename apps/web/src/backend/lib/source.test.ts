import { describe, expect, test } from "bun:test"

import { sourceFor } from "./source"

describe("sourceFor", () => {
  test("maps AI chat referrer hosts to stable source names", () => {
    expect(sourceFor("", "chatgpt.com")).toBe("chatgpt")
    expect(sourceFor("", "www.openai.com")).toBe("chatgpt")
    expect(sourceFor("", "claude.ai")).toBe("claude")
    expect(sourceFor("", "www.claude.ai")).toBe("claude")
    expect(sourceFor("", "gemini.google.com")).toBe("gemini")
    expect(sourceFor("", "bard.google.com")).toBe("gemini")
    expect(sourceFor("", "www.perplexity.ai")).toBe("perplexity")
    expect(sourceFor("", "copilot.microsoft.com")).toBe("copilot")
    expect(sourceFor("", "meta.ai")).toBe("meta ai")
    expect(sourceFor("", "chat.mistral.ai")).toBe("mistral")
    expect(sourceFor("", "grok.com")).toBe("grok")
  })

  test("does not mis-label broad google or bing as AI chat", () => {
    expect(sourceFor("", "www.google.com")).toBe("google")
    expect(sourceFor("", "google.co.uk")).toBe("google")
    expect(sourceFor("", "www.bing.com")).toBe("bing")
  })

  test("utm source wins over referrer host", () => {
    expect(sourceFor("Newsletter", "claude.ai")).toBe("newsletter")
    expect(sourceFor("chatgpt.com", "")).toBe("chatgpt")
    expect(sourceFor("perplexity.ai", "")).toBe("perplexity")
  })

  test("empty referrer is direct", () => {
    expect(sourceFor("", "")).toBe("direct")
  })
})
