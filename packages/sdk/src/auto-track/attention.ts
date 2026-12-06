import { compactProps } from "../utils"
import { documentSize, viewportSize } from "./element"
import type { TrackFn } from "./types"

const bandCount = 20

export function installAttentionTracking(track: TrackFn) {
  const bucket = new Array<number>(bandCount).fill(0)
  let last = performance.now()

  const sample = () => {
    const now = performance.now()
    const dt = Math.min(2_000, Math.max(0, now - last))
    last = now
    if (document.visibilityState === "hidden" || dt <= 0) return

    const root = document.documentElement
    const height = Math.max(
      root?.scrollHeight || 0,
      document.body?.scrollHeight || 0,
      1
    )
    const scrollTop = window.scrollY || root?.scrollTop || 0
    const top = scrollTop / height
    const bottom = Math.min(1, (scrollTop + (window.innerHeight || 0)) / height)
    const span = bottom - top
    if (span <= 0) return

    for (let index = 0; index < bandCount; index += 1) {
      const overlap =
        Math.min(bottom, (index + 1) / bandCount) - Math.max(top, index / bandCount)
      if (overlap > 0) {
        bucket[index] = (bucket[index] ?? 0) + dt * (overlap / span)
      }
    }
  }

  const flush = () => {
    sample()
    const total = bucket.reduce((sum, value) => sum + value, 0)
    if (total < 500) return
    track(
      "attention",
      compactProps({
        bands: bucket.map((value) => String(Math.round(value))).join(","),
        vp: viewportSize(),
        doc: documentSize(),
      })
    )
    bucket.fill(0)
  }

  const timer = window.setInterval(sample, 1_000)
  const flushTimer = window.setInterval(flush, 15_000)
  const onHide = () => {
    if (document.visibilityState === "hidden") flush()
  }
  document.addEventListener("visibilitychange", onHide)
  window.addEventListener("pagehide", flush)

  return () => {
    window.clearInterval(timer)
    window.clearInterval(flushTimer)
    document.removeEventListener("visibilitychange", onHide)
    window.removeEventListener("pagehide", flush)
    flush()
  }
}
