import type {
  ClientIdentity,
  FirstTouchSnapshot,
  TouchPoint,
} from "@zani-analytics/shared"

import { installAutoTracking } from "./auto-track"
import { installRecording } from "./record"
import type {
  AgentIdentifyInput,
  IdentifyTraits,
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

function loadAnonymousId(): string | undefined {
  try {
    const existing = localStorage.getItem(aidKey)
    if (existing && uuidPattern.test(existing)) return existing
    const id = newId()
    localStorage.setItem(aidKey, id)
    return id
  } catch {
    return undefined
  }
}

function loadBrowserSessionId(): string | undefined {
  try {
    const existing = localStorage.getItem(sidKey)
    const atRaw = localStorage.getItem(sidAtKey)
    const at = atRaw ? Number(atRaw) : NaN
    const fresh =
      existing &&
      uuidPattern.test(existing) &&
      Number.isFinite(at) &&
      Date.now() - at < browserSessionTimeoutMs
    if (fresh) {
      localStorage.setItem(sidAtKey, String(Date.now()))
      return existing
    }
    const id = newId()
    localStorage.setItem(sidKey, id)
    localStorage.setItem(sidAtKey, String(Date.now()))
    return id
  } catch {
    return undefined
  }
}

function readFirstTouch(): FirstTouchSnapshot | undefined {
  try {
    const raw = localStorage.getItem(ftKey)
    if (!raw) return
    const parsed = JSON.parse(raw) as FirstTouchSnapshot
    if (!parsed || typeof parsed !== "object") return
    return parsed
  } catch {
    return
  }
}

function writeFirstTouch(value: FirstTouchSnapshot) {
  try {
    localStorage.setItem(ftKey, JSON.stringify(value))
  } catch {
    // ignore quota / private mode
  }
}

function externalReferrer(value: string): string {
  try {
    const host = new URL(value).hostname
    if (host && host !== location.hostname) return value
  } catch {
    // ignore
  }
  return ""
}

function touchFrom(value: {
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  referrer?: string
  path?: string
  at?: number
}): TouchPoint {
  return {
    utmSource: value.utmSource,
    utmMedium: value.utmMedium,
    utmCampaign: value.utmCampaign,
    referrer: externalReferrer(value.referrer || ""),
    landing: (value.path || "").split("?")[0],
    at: typeof value.at === "number" ? value.at : undefined,
  }
}

export function createClient(options: ZaniClientOptions): ZaniPublicApi {
  const writeKey = options.writeKey.trim()
  if (!writeKey) {
    throw new Error("zani: writeKey is required")
  }

  const collectUrl = new URL(options.collectUrl)
  const identifyUrl = new URL(
    options.identifyUrl ?? new URL("/api/v1/identify", collectUrl)
  )
  const autoPageviews = options.autoPageviews !== false

  let path = ""
  let utms: Utms = {
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    utmContent: "",
    utmTerm: "",
  }
  let warnedOrigin = false
  const anonymousId = loadAnonymousId()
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

  const currentSessionId = () => loadBrowserSessionId()

  const captureUtms = () => {
    const next: Utms = {
      utmSource: readUtm("utm_source"),
      utmMedium: readUtm("utm_medium"),
      utmCampaign: readUtm("utm_campaign"),
      utmContent: readUtm("utm_content"),
      utmTerm: readUtm("utm_term"),
    }
    if (Object.values(next).some(Boolean)) utms = next
  }

  const firstTouch = (() => {
    const existing = readFirstTouch()
    if (existing && typeof existing.path === "string") return existing
    captureUtms()
    const value: FirstTouchSnapshot = {
      path: pagePath(),
      referrer: document.referrer || "",
      utmSource: utms.utmSource,
      utmMedium: utms.utmMedium,
      utmCampaign: utms.utmCampaign,
      utmContent: utms.utmContent,
      utmTerm: utms.utmTerm,
      at: Date.now(),
    }
    writeFirstTouch(value)
    return value
  })()

  const post = (url: URL, body: Record<string, unknown>) => {
    fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-write-key": writeKey,
      },
      body: JSON.stringify(body),
      keepalive: true,
    })
      .then((response) => {
        if (response.status !== 403 || warnedOrigin) return
        warnedOrigin = true
        return response.json().then((result: { domain?: string }) => {
          console.warn(
            `zani: ignored a pageview from ${location.hostname}. This write key only records ${result.domain || "its own domain"}.`
          )
        })
      })
      .catch(() => {})
  }

  const send = (
    name: string,
    referrer: string,
    props?: PropMap,
    identity?: ClientIdentity
  ) => {
    captureUtms()
    const body: Record<string, unknown> = {
      name,
      path: path || pagePath(),
      referrer,
      screen: screenSize(),
      utmSource: utms.utmSource || undefined,
      utmMedium: utms.utmMedium || undefined,
      utmCampaign: utms.utmCampaign || undefined,
      utmContent: utms.utmContent || undefined,
      utmTerm: utms.utmTerm || undefined,
      firstPath: firstTouch.path || undefined,
      firstReferrer: firstTouch.referrer || undefined,
      firstUtmSource: firstTouch.utmSource || undefined,
      firstUtmMedium: firstTouch.utmMedium || undefined,
      firstUtmCampaign: firstTouch.utmCampaign || undefined,
      firstUtmContent: firstTouch.utmContent || undefined,
      firstUtmTerm: firstTouch.utmTerm || undefined,
    }
    if (anonymousId) body.anonymousId = anonymousId
    const sessionId = currentSessionId()
    if (sessionId) body.sessionId = sessionId
    if (identity?.userId) body.userId = identity.userId
    if (identity?.email) body.email = identity.email
    if (props) body.props = props
    if (agentSession) body.actor = agentSession
    post(collectUrl, body)
  }

  let navSource = "load"
  const trackPage = (source?: string) => {
    const next = pagePath()
    if (next === path) return
    const referrer = path ? location.origin + path : document.referrer
    path = next
    const from = source || navSource
    navSource = "load"
    const props: Record<string, string | number | boolean | undefined> = {
      nav: from,
    }
    if (from === "load") {
      try {
        const nav = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined
        if (nav) {
          props.nav_type = nav.type
          if (Number.isFinite(nav.responseStart)) {
            props.ttfb = Math.round(nav.responseStart)
          }
        }
      } catch {
        // ignore
      }
    }
    send("pageview", referrer, normalizeProps(props))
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
    if (!path) path = pagePath()
    send(trimmed, document.referrer, normalizeProps(props))
  }

  const identifyAgent = (input: AgentIdentifyInput) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) return
    const provider =
      typeof input.provider === "string" ? input.provider.trim().slice(0, 64) : ""
    const agent =
      typeof input.agent === "string" ? input.agent.trim().slice(0, 128) : ""
    const runtime =
      typeof input.runtime === "string" ? input.runtime.trim().slice(0, 64) : ""
    const taskId =
      typeof input.taskId === "string" ? input.taskId.trim().slice(0, 128) : ""
    if (!provider && !agent) return
    if (!path) path = pagePath()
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
    post(collectUrl, {
      name: "agent_identify",
      path: path || pagePath(),
      referrer: document.referrer || "",
      screen: screenSize(),
      actor,
      anonymousId: anonymousId || undefined,
      sessionId: currentSessionId() || undefined,
      props,
    })
  }

  const identify = (
    userId: string | (ClientIdentity & PropMap),
    traits?: IdentifyTraits
  ) => {
    let id = ""
    let email = ""
    let props: PropMap | undefined
    if (typeof userId === "string") {
      id = userId.trim().slice(0, 128)
      if (traits && typeof traits === "object" && !Array.isArray(traits)) {
        if (typeof traits.email === "string") {
          email = traits.email.trim().slice(0, 254)
        }
        const { email: _email, ...rest } = traits
        props = normalizeProps(rest)
      }
    } else if (userId && typeof userId === "object" && !Array.isArray(userId)) {
      if (typeof userId.userId === "string") {
        id = userId.userId.trim().slice(0, 128)
      }
      if (typeof userId.id === "string" && !id) {
        id = userId.id.trim().slice(0, 128)
      }
      if (typeof userId.email === "string") {
        email = userId.email.trim().slice(0, 254)
      }
      const { userId: _userId, id: _id, email: _email, ...rest } = userId
      props = normalizeProps(rest)
    }
    if (!id && !email) return
    if (!path) path = pagePath()
    send("identify", document.referrer, props, {
      userId: id || undefined,
      email: email || undefined,
    })
    if (!id) return

    let lastTouch: TouchPoint | undefined
    try {
      const raw = localStorage.getItem(ltKey)
      lastTouch = raw ? (JSON.parse(raw) as TouchPoint) : undefined
    } catch {
      lastTouch = undefined
    }

    post(identifyUrl, {
      userId: id,
      email: email || undefined,
      firstTouch: touchFrom(firstTouch),
      lastTouch,
    })
  }

  const recordLastTouch = () => {
    const touch = touchFrom({
      ...utms,
      path: location.pathname,
      referrer: document.referrer || "",
      at: Date.now(),
    })
    if (!touch.utmSource && !touch.referrer) return
    try {
      localStorage.setItem(ltKey, JSON.stringify(touch))
    } catch {
      // ignore
    }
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
    captureUtms()
    recordLastTouch()
    trackPage("load")
  }

  const stopAutoTrack = installAutoTracking(track, options.autoTrack)

  const recordingsUrl = options.recordingsUrl
    ? new URL(options.recordingsUrl)
    : new URL("/api/v1/recordings", collectUrl)
  const stopRecording = installRecording({
    writeKey,
    recordingsUrl,
    options: options.record,
    getIdentity: () => ({
      anonymousId,
      sessionId: currentSessionId(),
      actor: agentSession
        ? {
            type: "agent",
            provider: agentSession.provider,
            agent: agentSession.agent,
            runtime: agentSession.runtime,
            taskId: agentSession.taskId,
          }
        : undefined,
    }),
  })

  return {
    track,
    identify,
    agent: { identify: identifyAgent },
    stopAutoTrack,
    stopRecording,
  }
}
