import { compactProps, pagePath } from "../utils"
import { documentSize, viewportSize } from "./element"
import type { TrackFn } from "./types"

function scrollPercent(): number {
  const root = document.documentElement
  const body = document.body
  const scrollTop = window.scrollY || root.scrollTop || body?.scrollTop || 0
  const height = Math.max(
    root.scrollHeight,
    body?.scrollHeight || 0,
    root.offsetHeight,
    body?.offsetHeight || 0
  )
  const view = window.innerHeight || root.clientHeight || 0
  const travel = Math.max(height - view, 1)
  return Math.min(100, Math.max(0, Math.round((scrollTop / travel) * 100)))
}

export function installScrollTracking(
  track: TrackFn,
  milestones: number[]
) {
  const sorted = [...new Set(milestones)]
    .filter((value) => value > 0 && value <= 100)
    .sort((a, b) => a - b)
  if (sorted.length === 0) return () => {}

  let path = pagePath()
  let fired = new Set<number>()
  let maxDepth = 0
  let ticking = false

  const resetForPath = () => {
    path = pagePath()
    fired = new Set()
    maxDepth = 0
  }

  const flush = () => {
    ticking = false
    const currentPath = pagePath()
    if (currentPath !== path) resetForPath()
    const depth = scrollPercent()
    if (depth > maxDepth) maxDepth = depth
    for (const mark of sorted) {
      if (depth < mark || fired.has(mark)) continue
      fired.add(mark)
      track(
        "scroll_depth",
        compactProps({
          depth: mark,
          max: maxDepth,
          vp: viewportSize(),
          doc: documentSize(),
        })
      )
    }
  }

  const onScroll = () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(flush)
  }

  const onVisibility = () => {
    if (document.visibilityState !== "hidden") return
    if (maxDepth <= 0) return
    track(
      "scroll_depth",
      compactProps({
        depth: maxDepth,
        max: maxDepth,
        final: true,
        vp: viewportSize(),
        doc: documentSize(),
      })
    )
  }

  addEventListener("scroll", onScroll, { passive: true })
  addEventListener("visibilitychange", onVisibility)
  return () => {
    removeEventListener("scroll", onScroll)
    removeEventListener("visibilitychange", onVisibility)
  }
}
