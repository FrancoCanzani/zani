import type { EventPropValue } from "@zani-analytics/shared"

import type { PropMap } from "./types"

export const namePattern = /^[a-z0-9_-]{1,32}$/
export const propKeyPattern = /^[a-z0-9_]{1,64}$/
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const maxPropKeys = 16
export const maxPropValueLength = 255
export const aidKey = "zani_aid"
export const sidKey = "zani_sid"
export const sidAtKey = "zani_sid_at"
export const ftKey = "zani_ft"
export const ltKey = "zani_lt"
export const agentKey = "zani_agent"
export const browserSessionTimeoutMs = 30 * 60 * 1000

export function pagePath(): string {
  const hash = location.hash
  if (hash.startsWith("#/") || hash.startsWith("#!/")) {
    const query = hash.indexOf("?")
    return location.pathname + (query < 0 ? hash : hash.slice(0, query))
  }
  return location.pathname
}

export function screenSize(): string | undefined {
  const width = window.screen?.width
  const height = window.screen?.height
  if (!width || !height) return
  return `${Math.round(width)}x${Math.round(height)}`
}

export function newId(): string {
  try {
    if (crypto.randomUUID) return crypto.randomUUID()
  } catch {
    // fall through
  }
  const bytes = new Uint8Array(16)
  try {
    crypto.getRandomValues(bytes)
  } catch {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = (Math.random() * 256) | 0
  }
  const version = bytes[6] ?? 0
  const variant = bytes[8] ?? 0
  bytes[6] = (version & 0x0f) | 0x40
  bytes[8] = (variant & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function normalizeProps(input: unknown): PropMap | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return
  const props: PropMap = {}
  let count = 0
  for (const [rawKey, rawValue] of Object.entries(input)) {
    if (count >= maxPropKeys) break
    if (rawValue === undefined) continue
    const keyName = String(rawKey).trim().toLowerCase()
    if (!propKeyPattern.test(keyName)) continue
    if (rawValue === null) {
      props[keyName] = null
      count += 1
      continue
    }
    const type = typeof rawValue
    if (type === "boolean") {
      props[keyName] = rawValue as boolean
      count += 1
      continue
    }
    if (type === "number") {
      if (!Number.isFinite(rawValue as number)) continue
      props[keyName] = rawValue as number
      count += 1
      continue
    }
    if (type !== "string") continue
    const value = (rawValue as string).trim().slice(0, maxPropValueLength)
    let ok = true
    for (let i = 0; i < value.length; i += 1) {
      if (value.charCodeAt(i) < 32) {
        ok = false
        break
      }
    }
    if (!ok) continue
    props[keyName] = value
    count += 1
  }
  return count > 0 ? props : undefined
}

export function compactProps(
  input: Record<string, EventPropValue | undefined>
): PropMap {
  const props: PropMap = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue
    props[key] = value
  }
  return props
}

export function readUtm(name: string): string {
  const value = new URLSearchParams(location.search).get(name)
  if (!value) return ""
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 80) return ""
  return trimmed
}
