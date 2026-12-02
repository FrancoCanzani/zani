import { compactProps } from "../utils"
import type { TrackFn } from "./types"

export function installPerformanceTracking(track: TrackFn) {
  const cleanups: Array<() => void> = []
  let lcpSent = false
  let cls = 0
  let inp = 0

  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined
    if (nav) {
      track(
        "web_vital",
        compactProps({
          metric: "navigation",
          ttfb: Math.round(nav.responseStart),
          dom: Math.round(nav.domContentLoadedEventEnd),
          load: Math.round(nav.loadEventEnd),
          type: nav.type,
        })
      )
    }
  } catch {
    // ignore
  }

  try {
    const po = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.entryType === "largest-contentful-paint" && !lcpSent) {
          lcpSent = true
          track(
            "web_vital",
            compactProps({
              metric: "LCP",
              value: Math.round(entry.startTime),
            })
          )
        }
        if (entry.entryType === "layout-shift") {
          const shift = entry as PerformanceEntry & {
            value?: number
            hadRecentInput?: boolean
          }
          if (!shift.hadRecentInput && typeof shift.value === "number") {
            cls += shift.value
          }
        }
        if (entry.entryType === "event") {
          const duration = (entry as PerformanceEntry & { duration?: number })
            .duration
          if (typeof duration === "number" && duration > inp) inp = duration
        }
      }
    })
    po.observe({
      type: "largest-contentful-paint",
      buffered: true,
    } as PerformanceObserverInit)
    po.observe({
      type: "layout-shift",
      buffered: true,
    } as PerformanceObserverInit)
    try {
      po.observe({
        type: "event",
        buffered: true,
        durationThreshold: 16,
      } as PerformanceObserverInit)
    } catch {
      // INP observer may be unavailable
    }
    cleanups.push(() => po.disconnect())
  } catch {
    // PerformanceObserver unavailable
  }

  const flush = () => {
    if (cls > 0) {
      track(
        "web_vital",
        compactProps({
          metric: "CLS",
          value: Math.round(cls * 1000) / 1000,
        })
      )
      cls = 0
    }
    if (inp > 0) {
      track(
        "web_vital",
        compactProps({
          metric: "INP",
          value: Math.round(inp),
        })
      )
      inp = 0
    }
  }

  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush()
  })
  cleanups.push(() => flush())

  return () => {
    for (const stop of cleanups) stop()
  }
}
