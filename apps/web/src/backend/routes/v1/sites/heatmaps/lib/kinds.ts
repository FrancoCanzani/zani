export const rageWindowMs = 1_000
export const rageDistancePx = 48
const rageScanLimit = 800

export type SpatialClick = {
  sessionId: string
  timestamp: number
  x: number
  y: number
  inert: boolean
}

export type KindFlags = {
  first: boolean
  last: boolean
  rage: boolean
  dead: boolean
  error: boolean
}

const interactiveTags = new Set([
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "summary",
  "label",
])

const interactiveRoles = new Set(["button", "link", "menuitem", "tab"])

export function isInertTarget(tag: string, role: string, href: string) {
  if (href.trim()) return false
  if (interactiveTags.has(tag)) return false
  if (interactiveRoles.has(role)) return false
  return true
}

export function classifySpatialClicks(
  clicks: SpatialClick[],
  errorsBySession: ReadonlyMap<string, readonly number[]>
): KindFlags[] {
  const flags: KindFlags[] = clicks.map(() => ({
    first: false,
    last: false,
    rage: false,
    dead: false,
    error: false,
  }))

  const bySession = new Map<string, number[]>()
  for (let index = 0; index < clicks.length; index += 1) {
    const row = clicks[index]!
    const list = bySession.get(row.sessionId) ?? []
    list.push(index)
    bySession.set(row.sessionId, list)
    flags[index]!.dead = row.inert
    flags[index]!.error = hasErrorSoon(
      errorsBySession.get(row.sessionId),
      row.timestamp
    )
  }

  for (const indexes of bySession.values()) {
    let first = indexes[0]!
    let last = indexes[0]!
    for (const index of indexes) {
      const timestamp = clicks[index]!.timestamp
      if (timestamp < clicks[first]!.timestamp) first = index
      if (timestamp >= clicks[last]!.timestamp) last = index
    }
    flags[first]!.first = true
    flags[last]!.last = true
    markRage(clicks, indexes, flags)
  }

  return flags
}

function hasErrorSoon(
  times: readonly number[] | undefined,
  timestamp: number
) {
  if (!times || times.length === 0) return false
  let lo = 0
  let hi = times.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (times[mid]! <= timestamp) lo = mid + 1
    else hi = mid
  }
  const next = times[lo]
  return next !== undefined && next - timestamp <= 2_000
}

function markRage(
  clicks: SpatialClick[],
  indexes: number[],
  flags: KindFlags[]
) {
  if (indexes.length < 3) return
  const ordered = [...indexes].sort(
    (a, b) => clicks[a]!.timestamp - clicks[b]!.timestamp
  )
  // A single session with thousands of clicks makes this window scan quadratic.
  const limit = Math.min(ordered.length, rageScanLimit)
  const reach = rageDistancePx * rageDistancePx
  for (let i = 0; i < limit; i += 1) {
    const origin = clicks[ordered[i]!]!
    const cluster = [ordered[i]!]
    for (let j = i + 1; j < limit; j += 1) {
      const other = clicks[ordered[j]!]!
      if (other.timestamp - origin.timestamp > rageWindowMs) break
      const dx = other.x - origin.x
      const dy = other.y - origin.y
      if (dx * dx + dy * dy <= reach) cluster.push(ordered[j]!)
    }
    if (cluster.length < 3) continue
    for (const index of cluster) flags[index]!.rage = true
  }
}
