import { compactProps } from "../utils"
import {
  actionableTarget,
  documentSize,
  interactionSource,
  snapshotElement,
  viewportSize,
} from "./element"
import { isIgnoredElement, sanitizeHostname, sanitizeUrl } from "./privacy"
import type { TrackFn } from "./types"

function isOutboundAnchor(anchor: HTMLAnchorElement): boolean {
  if (!anchor.href) return false
  if (anchor.target === "_blank") return true
  try {
    return new URL(anchor.href).hostname !== location.hostname
  } catch {
    return false
  }
}

function extensionOf(url: string): string {
  try {
    const path = new URL(url, location.href).pathname
    const match = path.match(/\.([a-z0-9]{1,8})$/i)
    return match?.[1]?.toLowerCase() || ""
  } catch {
    return ""
  }
}

export function installClickTracking(
  track: TrackFn,
  options: {
    clicks: boolean
    outbound: boolean
    downloads: boolean
    downloadExtensions: string[]
  }
) {
  if (!options.clicks && !options.outbound && !options.downloads) return () => {}

  const extensions = new Set(
    options.downloadExtensions.map((row) => row.toLowerCase())
  )

  const onClick = (event: MouseEvent) => {
    const el = actionableTarget(event.target)
    if (!el || isIgnoredElement(el)) return

    const snap = snapshotElement(el)
    const source = interactionSource(event)
    const x =
      "clientX" in event ? Math.round(Number(event.clientX) || 0) : undefined
    const y =
      "clientY" in event ? Math.round(Number(event.clientY) || 0) : undefined
    // Scroll offsets make viewport clientX/Y document-relative for heatmaps.
    const sx = Math.round(window.scrollX || window.pageXOffset || 0)
    const sy = Math.round(window.scrollY || window.pageYOffset || 0)
    const base = compactProps({
      tag: snap.tag,
      id: snap.id || undefined,
      cls: snap.cls || undefined,
      label: snap.label || undefined,
      href: snap.href || undefined,
      role: snap.role || undefined,
      source,
      vp: viewportSize(),
      doc: documentSize(),
      x,
      y,
      sx,
      sy,
    })

    const anchor = el instanceof HTMLAnchorElement ? el : el.closest("a[href]")
    if (anchor instanceof HTMLAnchorElement && !isIgnoredElement(anchor)) {
      const href = sanitizeUrl(anchor.href)
      const ext = extensionOf(href)
      if (options.downloads && ext && extensions.has(ext)) {
        const file = href.split("/").pop() || ""
        track(
          "file_download",
          compactProps({
            ...base,
            href,
            file: file.slice(0, 120),
            ext,
            host: sanitizeHostname(href) || undefined,
            confirmed: false,
          })
        )
        return
      }
      if (options.outbound && isOutboundAnchor(anchor)) {
        track(
          "outbound_click",
          compactProps({
            ...base,
            href,
            host: sanitizeHostname(href) || undefined,
          })
        )
        return
      }
    }

    if (options.clicks) {
      track("auto_click", base)
    }
  }

  document.addEventListener("click", onClick, true)
  return () => document.removeEventListener("click", onClick, true)
}
