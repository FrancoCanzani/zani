import { describe, expect, test } from "bun:test"
import { gunzipSync, gzipSync } from "node:zlib"

import {
  cloudflareRecordToServerEvent,
  decodeLogPayload,
  parseJsonRecords,
  vercelRecordToServerEvent,
} from "./log-drains"

function gzip(text: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(gzipSync(text))
}

describe("decodeLogPayload", () => {
  test("decodes plain UTF-8 text", async () => {
    const raw = new Uint8Array(new TextEncoder().encode('{"ok":true}\n'))
    expect(await decodeLogPayload(raw)).toBe('{"ok":true}\n')
  })

  test("decompresses gzip payloads", async () => {
    const body = '{"ClientRequestPath":"/pricing"}\n{"ClientRequestPath":"/docs"}\n'
    const compressed = gzip(body)
    expect(await decodeLogPayload(compressed, (b) => gunzipSync(b))).toBe(body)
  })
})

describe("parseJsonRecords", () => {
  test("parses NDJSON lines and skips malformed entries", () => {
    const records = parseJsonRecords('{"a":1}\nnot-json\n{"b":2}\n')
    expect(records).toEqual([{ a: 1 }, { b: 2 }])
  })

  test("parses JSON arrays", () => {
    const records = parseJsonRecords('[{"a":1},{"b":2}]')
    expect(records).toEqual([{ a: 1 }, { b: 2 }])
  })

  test("returns empty array for empty input", () => {
    expect(parseJsonRecords("   \n  ")).toEqual([])
  })
})

describe("cloudflareRecordToServerEvent", () => {
  test("maps an AI bot HTTP request including Web Bot Auth headers", () => {
    const event = cloudflareRecordToServerEvent({
      ClientRequestMethod: "GET",
      ClientRequestPath: "/docs/api",
      ClientRequestUserAgent:
        "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ChatGPT-User/1.0)",
      ClientIP: "23.98.142.176",
      EdgeResponseStatus: 200,
      ClientRequestReferer: "",
      EdgeStartTimestamp: 1733680000000000000,
      RequestHeaders: {
        Signature: "sig1=:abc:",
        "Signature-Input": 'sig1=("@authority")',
        "Signature-Agent": "https://chatgpt.com",
      },
    })

    expect(event).toEqual({
      type: "crawler",
      timestamp: 1733680000000,
      status: 200,
      page: {
        path: "/docs/api",
        referrer: undefined,
      },
      request: {
        userAgent:
          "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ChatGPT-User/1.0)",
        ip: "23.98.142.176",
        signature: "sig1=:abc:",
        signatureInput: 'sig1=("@authority")',
        signatureAgent: "https://chatgpt.com",
      },
    })
  })

  test("ignores human browser traffic so client script is not double-counted", () => {
    const event = cloudflareRecordToServerEvent({
      ClientRequestMethod: "GET",
      ClientRequestPath: "/",
      ClientRequestUserAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      ClientIP: "198.51.100.1",
      EdgeResponseStatus: 200,
    })
    expect(event).toBeNull()
  })

  test("ignores non-GET/HEAD methods and Logpush test payloads", () => {
    expect(
      cloudflareRecordToServerEvent({
        ClientRequestMethod: "POST",
        ClientRequestPath: "/api/submit",
        ClientRequestUserAgent: "GPTBot/1.2",
      })
    ).toBeNull()
    expect(cloudflareRecordToServerEvent({ content: "test" })).toBeNull()
  })
})

describe("vercelRecordToServerEvent", () => {
  test("maps a Vercel Log Drain proxy record for an AI crawler", () => {
    const event = vercelRecordToServerEvent({
      id: "log_1",
      source: "static",
      timestamp: 1733680001000,
      proxy: {
        timestamp: 1733680001000,
        method: "GET",
        path: "/pricing",
        statusCode: 200,
        clientIp: "34.234.10.2",
        userAgent: ["Mozilla/5.0 (compatible; Perplexity-User/1.0)"],
        referer: "",
      },
    })

    expect(event).toEqual({
      type: "crawler",
      timestamp: 1733680001000,
      status: 200,
      page: {
        path: "/pricing",
        referrer: undefined,
      },
      request: {
        userAgent: "Mozilla/5.0 (compatible; Perplexity-User/1.0)",
        ip: "34.234.10.2",
      },
    })
  })

  test("ignores build/stdout logs without proxy and human requests", () => {
    expect(
      vercelRecordToServerEvent({
        id: "log_2",
        source: "build",
        message: "Build completed",
      })
    ).toBeNull()

    expect(
      vercelRecordToServerEvent({
        proxy: {
          method: "GET",
          path: "/",
          statusCode: 200,
          userAgent: [
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
          ],
        },
      })
    ).toBeNull()
  })

  test("drops invalid statusCode like -1", () => {
    const event = vercelRecordToServerEvent({
      proxy: {
        method: "GET",
        path: "/llms.txt",
        statusCode: -1,
        userAgent: "ClaudeBot/1.0",
      },
    })
    expect(event?.status).toBeUndefined()
  })
})
