import { createBaseClient, type RecorderInstaller } from "./base-client"
import type { AutoTrackOptions } from "./auto-track"
import type { RecordOptions } from "./record/types"

declare global {
  interface Window {
    zani?: ReturnType<typeof createBaseClient>
    __zaniReplay?: RecorderInstaller
  }
}

function truthy(value: string | null): boolean {
  if (!value) return false
  const normalized = value.trim().toLowerCase()
  return normalized === "1" || normalized === "true" || normalized === "yes"
}

function parseList(value: string | null): string[] | undefined {
  if (!value) return
  const rows = value
    .split(",")
    .map((row) => row.trim())
    .filter(Boolean)
  return rows.length > 0 ? rows : undefined
}

function autoTrackFromScript(el: HTMLScriptElement): AutoTrackOptions | undefined {
  const interactions = parseList(el.getAttribute("data-interactions"))
  const options: AutoTrackOptions = {
    clicks: truthy(el.getAttribute("data-track-clicks")),
    outbound: truthy(el.getAttribute("data-track-outbound")),
    scroll: truthy(el.getAttribute("data-track-scroll")),
    forms: truthy(el.getAttribute("data-track-forms")),
    downloads: truthy(el.getAttribute("data-track-downloads")),
    errors: truthy(el.getAttribute("data-track-errors")),
    resources: truthy(el.getAttribute("data-track-resources")),
    performance: truthy(el.getAttribute("data-track-performance")),
    downloadExtensions: parseList(el.getAttribute("data-download-extensions")),
  }

  if (interactions) {
    for (const row of interactions) {
      switch (row) {
        case "clicks":
          options.clicks = true
          break
        case "outbound":
          options.outbound = true
          break
        case "scroll":
          options.scroll = true
          break
        case "forms":
          options.forms = true
          break
        case "downloads":
          options.downloads = true
          break
        case "errors":
          options.errors = true
          break
        case "resources":
          options.resources = true
          break
        case "performance":
          options.performance = true
          break
        case "all":
          options.clicks = true
          options.outbound = true
          options.scroll = true
          options.forms = true
          options.downloads = true
          options.errors = true
          options.resources = true
          options.performance = true
          break
        default:
          break
      }
    }
  }

  const enabled = Object.entries(options).some(([key, value]) => {
    if (key === "downloadExtensions" || key === "scrollMilestones") return false
    return value === true
  })
  return enabled ? options : undefined
}

function recordFromScript(el: HTMLScriptElement): RecordOptions | undefined {
  if (!truthy(el.getAttribute("data-replay"))) return
  return {
    enabled: true,
    blockSelector: el.getAttribute("data-replay-block") || undefined,
    maskTextSelector: el.getAttribute("data-replay-mask") || undefined,
    maskAllInputs: !truthy(el.getAttribute("data-replay-unmask-inputs")),
  }
}

function lazyRecorder(replayUrl: URL): RecorderInstaller {
  return (input) => {
    if (typeof window.__zaniReplay === "function") {
      return window.__zaniReplay(input)
    }
    let stopped = false
    let stop: (() => void) | undefined
    const script = document.createElement("script")
    script.async = true
    script.src = replayUrl.toString()
    script.onload = () => {
      if (stopped || typeof window.__zaniReplay !== "function") return
      stop = window.__zaniReplay(input)
    }
    ;(document.head || document.documentElement).appendChild(script)
    return () => {
      stopped = true
      stop?.()
    }
  }
}

;(() => {
  const el = document.currentScript
  if (!(el instanceof HTMLScriptElement)) return
  // Installations use data-key; data-project was never part of the public API.
  const key = el.getAttribute("data-key")
  if (!key) return
  const collectUrl = new URL("/api/v1/collect", el.src)
  const recordingsUrl = new URL("/api/v1/recordings", el.src)
  const record = recordFromScript(el)
  const replayUrl = new URL("/replay.js", el.src)
  window.zani = createBaseClient(
    {
      writeKey: key,
      collectUrl,
      recordingsUrl,
      autoPageviews: true,
      autoTrack: autoTrackFromScript(el),
      record,
    },
    record?.enabled ? lazyRecorder(replayUrl) : undefined
  )
})()
