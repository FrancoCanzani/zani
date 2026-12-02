import { useEffect, useRef, useState } from "react"

import type { ClickHeatmap } from "../api"

function heatColor(weight: number): string {
  const t = Math.min(1, Math.max(0, weight))
  const r = Math.round(255 * Math.min(1, t * 1.4))
  const g = Math.round(255 * Math.max(0, 1 - t * 1.2) * 0.55)
  const b = Math.round(40 + 80 * (1 - t))
  const a = 0.22 + t * 0.58
  return `rgba(${r},${g},${b},${a})`
}

function pageUrl(domain: string, path: string) {
  const pathname = path.startsWith("/") ? path : `/${path}`
  // Playground demo lives on the app origin, not the customer's site domain.
  if (
    pathname === "/__playground__/demo" ||
    pathname.startsWith("/__playground__/demo/")
  ) {
    return `${window.location.origin}${pathname}`
  }
  const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "")
  return `https://${host}${pathname}`
}

export function ClickHeatmapCanvas({
  heatmap,
  domain,
  scrollDepth = null,
}: {
  heatmap: ClickHeatmap
  domain: string
  scrollDepth?: number | null
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const frameReadyRef = useRef(false)
  const [stageWidth, setStageWidth] = useState(720)
  const [readyUrl, setReadyUrl] = useState<string | null>(null)
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null)

  const docWidth = Math.max(320, heatmap.page.docWidth || 1280)
  const docHeight = Math.max(
    480,
    heatmap.page.docHeight || Math.round(docWidth * 1.4)
  )
  const scale = Math.min(1, stageWidth / docWidth)
  const scaledHeight = Math.round(docHeight * scale)
  const previewUrl = pageUrl(domain, heatmap.path || "/")
  const frameState =
    blockedUrl === previewUrl
      ? "blocked"
      : readyUrl === previewUrl
        ? "ready"
        : "loading"

  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    const sync = () => setStageWidth(node.clientWidth || 720)
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    frameReadyRef.current = false
    const timer = window.setTimeout(() => {
      if (!frameReadyRef.current) setBlockedUrl(previewUrl)
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [previewUrl])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const cssWidth = Math.max(1, Math.round(docWidth * scale))
    const cssHeight = Math.max(1, Math.round(docHeight * scale))
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(cssWidth * dpr)
    canvas.height = Math.round(cssHeight * dpr)
    canvas.style.width = `${cssWidth}px`
    canvas.style.height = `${cssHeight}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssWidth, cssHeight)

    if (frameState !== "ready") {
      ctx.fillStyle = "hsl(var(--muted) / 0.45)"
      ctx.fillRect(0, 0, cssWidth, cssHeight)
      ctx.fillStyle = "hsl(var(--muted-foreground) / 0.55)"
      ctx.font = "12px ui-sans-serif, system-ui, sans-serif"
      ctx.fillText(heatmap.path || "/", 16, 28)
      ctx.fillText(
        frameState === "blocked"
          ? "Live page blocked framing — density only"
          : "Loading page preview…",
        16,
        48
      )
    }

    const cellW = cssWidth / heatmap.grid.width
    const cellH = cssHeight / heatmap.grid.height
    for (const cell of heatmap.grid.cells) {
      const x = cell.x * cellW
      const y = cell.y * cellH
      ctx.fillStyle = heatColor(cell.weight)
      ctx.beginPath()
      ctx.arc(
        x + cellW / 2,
        y + cellH / 2,
        Math.max(cellW, cellH) * (0.5 + cell.weight * 0.95),
        0,
        Math.PI * 2
      )
      ctx.fill()
    }
  }, [docHeight, docWidth, frameState, heatmap, scale])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || scrollDepth == null) return
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    const target = (Math.min(100, Math.max(0, scrollDepth)) / 100) * maxScroll
    scroller.scrollTo({ top: target, behavior: "smooth" })
  }, [scrollDepth, scaledHeight, stageWidth])

  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-background shadow-[inset_0_1px_0_0_hsl(var(--border)/0.4)]">
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-[12px] text-foreground">
            {heatmap.path || "/"}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {frameState === "ready"
              ? `Live preview · ${domain}`
              : frameState === "blocked"
                ? `Preview unavailable · ${domain}`
                : `Loading ${domain}…`}
          </p>
        </div>
        <a
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Open page
        </a>
      </div>

      <div
        ref={scrollerRef}
        className="max-h-[min(70vh,720px)] overflow-auto bg-muted/25"
      >
        <div ref={stageRef} className="relative w-full">
          <div
            className="relative mx-auto"
            style={{
              width: Math.round(docWidth * scale),
              height: scaledHeight,
            }}
          >
            <iframe
              key={previewUrl}
              title={`Page preview for ${heatmap.path}`}
              src={previewUrl}
              sandbox="allow-scripts allow-same-origin"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-white"
              style={{
                width: docWidth,
                height: docHeight,
                transform: `scale(${scale})`,
              }}
              onLoad={() => {
                frameReadyRef.current = true
                setReadyUrl(previewUrl)
                setBlockedUrl((current) =>
                  current === previewUrl ? null : current
                )
              }}
              onError={() => {
                frameReadyRef.current = false
                setBlockedUrl(previewUrl)
              }}
            />
            {frameState === "loading" ? (
              <div className="absolute inset-0 animate-pulse bg-muted/60" />
            ) : null}
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute left-0 top-0"
              aria-label={`Click heatmap for ${heatmap.path}`}
            />
            {scrollDepth != null ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 top-0 border-b-2 border-foreground/70"
                style={{
                  height: `${Math.min(100, Math.max(0, scrollDepth))}%`,
                  background:
                    "linear-gradient(to bottom, hsl(var(--foreground) / 0.08), hsl(var(--foreground) / 0.02))",
                }}
              >
                <span className="absolute bottom-1 right-2 rounded-md bg-background/90 px-1.5 py-0.5 font-mono text-[10px] text-foreground shadow-sm">
                  {Math.round(scrollDepth)}% scrolled
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
