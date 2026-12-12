import type { FirstTouchSnapshot } from "@zani-analytics/shared"

import { installAutoTracking } from "./auto-track"
import type {
  AgentIdentifyInput,
  PropMap,
  ZaniClientOptions,
  ZaniPublicApi,
} from "./types"
import {
  agentKey,
  aidKey,
  browserSessionTimeoutMs,
  ftKey,
  ltKey,
  namePattern,
  newId,
  normalizeProps,
  pagePath,
  readUtm,
  screenSize,
  sidAtKey,
  sidKey,
  uuidPattern,
} from "./utils"

type Utms = {
  utmSource: string
  utmMedium: string
  utmCampaign: string
  utmContent: string
  utmTerm: string
}

function storage() {
  const memory = new Map<string, string>()
  let persistent = true
  return {
    get(key: string) {
      if (persistent) {
        try {
          return localStorage.getItem(key)
        } catch {
          persistent = false
        }
      }
      return memory.get(key) ?? null
    },
    set(key: string, value: string) {
      memory.set(key, value)
      if (!persistent) return
      try {
        localStorage.setItem(key, value)
      } catch {
        persistent = false
      }
    },
  }
}

function readTouch(raw: string | null, visitor: string, session?: string) {
  if (!raw) return
  try {
    const value = JSON.parse(raw)
    if (
      !value ||
      typeof value.path !== "string" ||
      !value.path ||
      value.path.length > 1024
    )
      return
    if (value.visitor && value.visitor !== visitor) return
    if (session && value.session !== session) return
    if (typeof value.referrer !== "string" || value.referrer.length > 2048)
      return
    for (const key of [
      "utmSource",
      "utmMedium",
      "utmCampaign",
      "utmContent",
      "utmTerm",
    ]) {
      if (typeof value[key] !== "string" || value[key].length > 80) return
    }
    return value as FirstTouchSnapshot
  } catch {
    return
  }
}

function externalReferrer() {
  try {
    const url = new URL(document.referrer)
    if (
      url.hostname.replace(/^www\./, "") ===
      location.hostname.replace(/^www\./, "")
    )
      return ""
    return (url.origin + url.pathname).slice(0, 2048)
  } catch {
    return ""
  }
}

function currentUtms(): Utms {
  return {
    utmSource: readUtm("utm_source"),
    utmMedium: readUtm("utm_medium"),
    utmCampaign: readUtm("utm_campaign"),
    utmContent: readUtm("utm_content"),
    utmTerm: readUtm("utm_term"),
  }
}

export function createBaseClient(options: ZaniClientOptions): ZaniPublicApi {
  const writeKey = options.writeKey.trim()
  if (!writeKey) {
    throw new Error("zani: writeKey is required")
  }

  const collectUrl = new URL(options.collectUrl)
  const autoPageviews = options.autoPageviews !== false

  let path = ""
  let warnedOrigin = false
  const store = storage()
  const storedId = store.get(aidKey)
  const returning = storedId && uuidPattern.test(storedId)
  const anonymousId = returning ? storedId : newId()
  if (!returning) store.set(aidKey, anonymousId)
  const initialReferrer = externalReferrer()
  const firstTouch = (returning &&
    readTouch(store.get(ftKey), anonymousId)) || {
    path: pagePath().slice(0, 1024),
    referrer: initialReferrer,
    ...currentUtms(),
    at: Date.now(),
  }
  store.set(ftKey, JSON.stringify({ ...firstTouch, visitor: anonymousId }))
  let initial = true
  let previousSearch = ""
  const currentVisit = () => {
    const now = Date.now()
    const saved = store.get(sidKey)
    const last = Number(store.get(sidAtKey))
    const fresh =
      (!initial || returning) &&
      saved &&
      uuidPattern.test(saved) &&
      last > 0 &&
      last <= now &&
      now - last < browserSessionTimeoutMs
    const sessionId = fresh ? saved : newId()
    const campaign = currentUtms()
    const tagged =
      (initial || previousSearch !== location.search) &&
      Object.values(campaign).some(Boolean)
    const external = initial ? initialReferrer : ""
    const previous =
      fresh && !external && !tagged
        ? readTouch(store.get(ltKey), anonymousId, sessionId)
        : undefined
    const touch = previous ?? {
      path: pagePath().slice(0, 1024),
      referrer: external,
      ...(tagged
        ? campaign
        : {
            utmSource: "",
            utmMedium: "",
            utmCampaign: "",
            utmContent: "",
            utmTerm: "",
          }),
      at: now,
    }
    initial = false
    previousSearch = location.search
    store.set(sidKey, sessionId)
    store.set(sidAtKey, String(now))
    if (!previous)
      store.set(
        ltKey,
        JSON.stringify({ ...touch, session: sessionId, visitor: anonymousId })
      )
    return { sessionId, touch }
  }

  type AgentSession = {
    type: "agent"
    provider?: string
    agent?: string
    runtime?: string
    taskId?: string
  }
  const readAgentSession = (): AgentSession | undefined => {
    try {
      const raw = sessionStorage.getItem(agentKey)
      if (!raw) return
      const parsed = JSON.parse(raw) as AgentSession
      if (!parsed || parsed.type !== "agent") return
      return parsed
    } catch {
      return
    }
  }
  let agentSession = readAgentSession()
  const writeAgentSession = (value: AgentSession) => {
    agentSession = value
    try {
      sessionStorage.setItem(agentKey, JSON.stringify(value))
    } catch {
      // ignore quota / private mode
    }
  }

  const post = (body: Record<string, unknown>) => {
    const payload = JSON.stringify({ ...body, eventId: newId() })
    const deliver = async (retry: boolean) => {
      try {
        const response = await fetch(collectUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-write-key": writeKey,
          },
          body: payload,
          keepalive: true,
        })
        if (response.status === 403 && !warnedOrigin) {
          warnedOrigin = true
          console.warn(
            `zani: ignored an event from ${location.hostname}. Check the site's domain.`
          )
        }
        if (response.status < 500) return
      } catch {
        // A lost response can follow a committed event. Reuse its id on retry.
      }
      if (retry) setTimeout(() => void deliver(false), 500)
    }
    void deliver(true)
  }

  const send = (name: string, props?: PropMap) => {
    const { sessionId, touch } = currentVisit()
    const body: Record<string, unknown> = {
      name,
      path: pagePath(),
      referrer: touch.referrer,
      anonymousId,
      sessionId,
      screen: screenSize(),
      utmSource: touch.utmSource || undefined,
      utmMedium: touch.utmMedium || undefined,
      utmCampaign: touch.utmCampaign || undefined,
      utmContent: touch.utmContent || undefined,
      utmTerm: touch.utmTerm || undefined,
      firstPath: firstTouch.path || undefined,
      firstReferrer: firstTouch.referrer || undefined,
      firstUtmSource: firstTouch.utmSource || undefined,
      firstUtmMedium: firstTouch.utmMedium || undefined,
      firstUtmCampaign: firstTouch.utmCampaign || undefined,
      firstUtmContent: firstTouch.utmContent || undefined,
      firstUtmTerm: firstTouch.utmTerm || undefined,
    }
    if (props) body.props = props
    if (agentSession) body.actor = agentSession
    post(body)
  }

  let navSource = "load"
  const trackPage = (source?: string) => {
    const next = pagePath()
    if (next === path) return
    path = next
    const from = source || navSource
    navSource = "load"
    const props: Record<string, string | number | boolean | undefined> = {
      nav: from,
    }
    let responseStatus: number | undefined
    if (from === "load") {
      try {
        const nav = performance.getEntriesByType("navigation")[0] as
          | (PerformanceNavigationTiming & { responseStatus?: number })
          | undefined
        if (nav) {
          props.nav_type = nav.type
          if (Number.isFinite(nav.responseStart)) {
            props.ttfb = Math.round(nav.responseStart)
          }
          if (
            typeof nav.responseStatus === "number" &&
            nav.responseStatus > 0
          ) {
            responseStatus = nav.responseStatus
          }
        }
      } catch {
        // ignore
      }
    }
    send("pageview", normalizeProps(props))
    if (responseStatus === 404) {
      send("not_found", normalizeProps({ path }))
    }
  }

  const track = (name: string, props?: PropMap) => {
    if (typeof name !== "string") return
    const trimmed = name.trim().toLowerCase()
    if (
      !namePattern.test(trimmed) ||
      trimmed === "pageview" ||
      trimmed === "identify"
    ) {
      return
    }
    send(trimmed, normalizeProps(props))
  }

  const identifyAgent = (input: AgentIdentifyInput) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) return
    const provider =
      typeof input.provider === "string"
        ? input.provider.trim().slice(0, 64)
        : ""
    const agent =
      typeof input.agent === "string" ? input.agent.trim().slice(0, 128) : ""
    const runtime =
      typeof input.runtime === "string" ? input.runtime.trim().slice(0, 64) : ""
    const taskId =
      typeof input.taskId === "string" ? input.taskId.trim().slice(0, 128) : ""
    if (!provider && !agent) return
    const actor = {
      type: "agent" as const,
      provider: provider || undefined,
      agent: agent || undefined,
      runtime: runtime || undefined,
      taskId: taskId || undefined,
    }
    writeAgentSession(actor)
    const props = normalizeProps({
      ...(agent ? { agent } : {}),
      ...(runtime ? { runtime } : {}),
      ...(taskId ? { task_id: taskId } : {}),
    })
    send("agent_identify", props)
  }

  if (autoPageviews) {
    const push = history.pushState.bind(history)
    const replace = history.replaceState.bind(history)
    history.pushState = function (...args: Parameters<History["pushState"]>) {
      const result = push(...args)
      trackPage("pushstate")
      return result
    }
    history.replaceState = function (
      ...args: Parameters<History["replaceState"]>
    ) {
      const result = replace(...args)
      trackPage("replacestate")
      return result
    }
    addEventListener("popstate", () => trackPage("popstate"))
    addEventListener("hashchange", () => trackPage("hashchange"))
    trackPage("load")
  }

  const stopAutoTrack = installAutoTracking(track, options.autoTrack)

  return {
    track,
    agent: { identify: identifyAgent },
    stopAutoTrack,
  }
}
