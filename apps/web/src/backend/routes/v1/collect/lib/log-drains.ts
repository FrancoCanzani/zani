import { classifyActor } from "../../../../lib/actor"

import type { ServerCollectBody } from "./server-schema"

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function asStatus(value: unknown): number | undefined {
  const num =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseInt(value, 10)
        : Number.NaN
  if (!Number.isInteger(num) || num < 100 || num > 599) return undefined
  return num
}

function parseTimestampMs(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    if (value > 1e15) return Math.floor(value / 1e6)
    if (value > 1e12) return Math.floor(value)
    return Math.floor(value * 1000)
  }
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return undefined
    if (/^\d+$/.test(trimmed)) return parseTimestampMs(Number(trimmed))
    const parsed = Date.parse(trimmed)
    if (!Number.isNaN(parsed) && parsed > 0) return parsed
  }
  return undefined
}

function isAutomatedUserAgent(userAgent: string): boolean {
  return classifyActor({ userAgent }).type !== "human"
}

function headerValue(
  headers: Record<string, unknown> | null,
  name: string
): string | undefined {
  if (!headers) return undefined
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== target) continue
    if (typeof value === "string") return asString(value)
    if (Array.isArray(value)) return asString(value[0])
  }
  return undefined
}

export async function decodeLogPayload(
  rawBytes: Uint8Array<ArrayBuffer>,
  gunzip?: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array
): Promise<string> {
  if (rawBytes.length >= 2 && rawBytes[0] === 0x1f && rawBytes[1] === 0x8b) {
    if (typeof DecompressionStream !== "undefined") {
      const stream = new Blob([rawBytes])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"))
      return new Response(stream).text()
    }
    if (gunzip) {
      return new TextDecoder().decode(gunzip(rawBytes))
    }
    throw new Error("gzip decompression unavailable")
  }
  return new TextDecoder().decode(rawBytes)
}

export function parseJsonRecords(text: string): unknown[] {
  const trimmed = text.trim()
  if (!trimmed) return []

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const records: unknown[] = []
  for (const line of trimmed.split(/\r?\n/)) {
    const entry = line.trim()
    if (!entry) continue
    try {
      records.push(JSON.parse(entry))
    } catch {
      // Skip malformed lines so one bad record doesn't drop the batch.
    }
  }
  return records
}

export function cloudflareRecordToServerEvent(
  record: unknown
): ServerCollectBody | null {
  const obj = asObject(record)
  if (!obj) return null

  const method = asString(obj.ClientRequestMethod)?.toUpperCase()
  if (method && method !== "GET" && method !== "HEAD") return null

  const rawPath =
    asString(obj.ClientRequestPath) ?? asString(obj.ClientRequestURI)
  if (!rawPath) return null

  const userAgent = asString(obj.ClientRequestUserAgent) ?? ""
  if (!userAgent || !isAutomatedUserAgent(userAgent)) return null

  const headers = asObject(obj.RequestHeaders)
  const ip = asString(obj.ClientIP)
  const referrer = asString(obj.ClientRequestReferer)
  const status = asStatus(obj.EdgeResponseStatus)
  const timestamp = parseTimestampMs(obj.EdgeStartTimestamp)

  return {
    type: "crawler",
    timestamp,
    status,
    page: {
      path: rawPath,
      referrer,
    },
    request: {
      userAgent,
      ip,
      signature: headerValue(headers, "signature"),
      signatureInput: headerValue(headers, "signature-input"),
      signatureAgent: headerValue(headers, "signature-agent"),
    },
  }
}

export function vercelRecordToServerEvent(
  record: unknown
): ServerCollectBody | null {
  const obj = asObject(record)
  if (!obj) return null

  const proxy = asObject(obj.proxy)
  if (!proxy) return null

  const method = asString(proxy.method)?.toUpperCase()
  if (method && method !== "GET" && method !== "HEAD") return null

  const rawPath = asString(proxy.path) ?? asString(obj.path)
  if (!rawPath) return null

  const rawUa = proxy.userAgent
  const userAgent =
    (Array.isArray(rawUa) ? asString(rawUa[0]) : asString(rawUa)) ?? ""
  if (!userAgent || !isAutomatedUserAgent(userAgent)) return null

  const ip = asString(proxy.clientIp)
  const referrer = asString(proxy.referer)
  const status = asStatus(proxy.statusCode) ?? asStatus(obj.statusCode)
  const timestamp =
    parseTimestampMs(proxy.timestamp) ?? parseTimestampMs(obj.timestamp)

  return {
    type: "crawler",
    timestamp,
    status,
    page: {
      path: rawPath,
      referrer,
    },
    request: {
      userAgent,
      ip,
    },
  }
}
