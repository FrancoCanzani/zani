import { compactProps } from "../utils"
import { sanitizeUrl } from "./privacy"
import type { TrackFn } from "./types"

function fingerprint(parts: Array<string | undefined>): string {
  return parts
    .map((part) => (part || "").trim().toLowerCase())
    .join("|")
    .slice(0, 200)
}

export function installErrorTracking(
  track: TrackFn,
  options: { errors: boolean; resources: boolean }
) {
  if (!options.errors && !options.resources) return () => {}

  const seen = new Set<string>()
  const remember = (key: string) => {
    if (seen.has(key)) return false
    seen.add(key)
    if (seen.size > 100) {
      const first = seen.values().next().value
      if (first) seen.delete(first)
    }
    return true
  }

  const onError = (event: Event) => {
    if (!(event instanceof ErrorEvent)) return
    const target = event.target
    const isResource =
      target instanceof HTMLElement &&
      target !== (window as unknown as HTMLElement) &&
      (target instanceof HTMLScriptElement ||
        target instanceof HTMLLinkElement ||
        target instanceof HTMLImageElement ||
        target instanceof HTMLVideoElement ||
        target instanceof HTMLAudioElement ||
        target instanceof HTMLSourceElement)

    if (isResource) {
      if (!options.resources) return
      const raw =
        ("src" in target && typeof target.src === "string" && target.src) ||
        ("href" in target &&
          typeof (target as HTMLLinkElement).href === "string" &&
          (target as HTMLLinkElement).href) ||
        ""
      if (!raw) return
      const url = sanitizeUrl(raw)
      const kind = target.tagName.toLowerCase()
      const key = fingerprint(["resource", kind, url])
      if (!remember(key)) return
      track("resource_error", compactProps({ kind, url }))
      return
    }

    if (!options.errors) return
    const message = String(event.message || "error").slice(0, 160)
    const source = event.filename ? sanitizeUrl(event.filename) : ""
    const key = fingerprint(["js", message, source, String(event.lineno || 0)])
    if (!remember(key)) return
    track(
      "js_error",
      compactProps({
        message,
        source: source || undefined,
        line: event.lineno || undefined,
        col: event.colno || undefined,
        kind: "exception",
      })
    )
  }

  const onRejection = (event: PromiseRejectionEvent) => {
    if (!options.errors) return
    const reason = event.reason
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
          ? reason
          : "unhandledrejection"
    const key = fingerprint(["promise", message.slice(0, 160)])
    if (!remember(key)) return
    track(
      "js_error",
      compactProps({
        message: message.slice(0, 160),
        kind: "unhandledrejection",
      })
    )
  }

  addEventListener("error", onError, true)
  addEventListener("unhandledrejection", onRejection)

  return () => {
    removeEventListener("error", onError, true)
    removeEventListener("unhandledrejection", onRejection)
  }
}
