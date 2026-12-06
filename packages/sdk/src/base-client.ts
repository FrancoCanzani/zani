import type { ClientIdentity, FirstTouchSnapshot } from "@zani-analytics/shared"

import { installAutoTracking } from "./auto-track"
import type { RecordIdentity, RecordOptions } from "./record/types"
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

export type RecorderInstaller = (input: {
  writeKey: string
  recordingsUrl: URL
  options?: RecordOptions
  getIdentity: () => RecordIdentity
}) => () => void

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

export function createBaseClient(
  options: ZaniClientOptions,
  installRecorder?: RecorderInstaller
): ZaniPublicApi {
  const writeKey = options.writeKey.trim()
  if (!writeKey) {
    throw new Error("zani: writeKey is required")
  }

  const collectUrl = new URL(options.collectUrl)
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
          if (typeof nav.responseStatus === "number" && nav.responseStatus > 0) {
            responseStatus = nav.responseStatus
          }
        }
      } catch {
        // ignore
      }
    }
    send("pageview", referrer, normalizeProps(props))
    if (responseStatus === 404) {
      send("not_found", referrer, normalizeProps({ path }))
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
    trackPage("load")
  }

  const stopAutoTrack = installAutoTracking(track, options.autoTrack)

  const recordingsUrl = options.recordingsUrl
    ? new URL(options.recordingsUrl)
    : new URL("/api/v1/recordings", collectUrl)
  const stopRecording =
    installRecorder && options.record?.enabled
      ? installRecorder({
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
      : undefined

  return {
    track,
    agent: { identify: identifyAgent },
    stopAutoTrack,
    stopRecording,
  }
}
