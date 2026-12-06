import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react"

import type {
  AttentionHeatmap,
  ClickHeatmap,
  ClickKind,
  HeatmapPageSize,
  ScrollHeatmap,
} from "../api"

export type HeatmapMode = "click" | "scroll" | "attention"
export type HeatmapDevice = "desktop" | "mobile" | "tablet"

const clickKindLabels: Record<ClickKind, string> = {
  all: "All clicks",
  dead: "Dead clicks",
  rage: "Rage clicks",
  error: "Error clicks",
  first: "First clicks",
  last: "Last clicks",
}

const deviceLabels: Record<HeatmapDevice, string> = {
  desktop: "Desktop",
  mobile: "Mobile",
  tablet: "Tablet",
}

function pageUrl(domain: string, path: string) {
  const pathname = path.startsWith("/") ? path : `/${path}`
  const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "")
  if (import.meta.env.DEV && host === "localhost") {
    return `http://localhost:5180${pathname}`
  }
  return `https://${host}${pathname}`
}

function reachColor(amount: number, alpha: number) {
  const t = Math.min(1, Math.max(0, amount))
  const r = t < 0.5 ? Math.round(37 + t * 2 * 180) : 255
  const g =
    t < 0.5 ? Math.round(99 + t * 2 * 120) : Math.round(196 * (1 - (t - 0.5) * 2))
  const b = t < 0.5 ? Math.round(235 * (1 - t * 2)) : Math.round(48 * (1 - (t - 0.5) * 2))
  return `rgba(${r},${g},${b},${alpha})`
}

function heatStop(weight: number, alpha: number) {
  const t = Math.min(1, Math.max(0, weight))
  const g = Math.round(210 * (1 - t))
  return `rgba(255,${g},${Math.round(48 * (1 - t))},${alpha})`
}

function formatSpan(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`
}

function kindCount(
  cell: { count: number } & Partial<Record<Exclude<ClickKind, "all">, number>>,
  kind: ClickKind
) {
  if (kind === "all") return cell.count
  return cell[kind] ?? 0
}

function elementLabel(row: ClickHeatmap["elements"][number]) {
  const name = `${row.tag}${row.id ? `#${row.id}` : ""}`
  return row.label ? `${name} · ${row.label}` : name
}

function frameSize(
  mode: HeatmapMode,
  click: ClickHeatmap | undefined,
  scroll: ScrollHeatmap | undefined,
  attention: AttentionHeatmap | undefined
): HeatmapPageSize {
  const preferred =
    mode === "scroll"
      ? scroll?.page
      : mode === "attention"
        ? attention?.page
        : click?.page
  return (
    preferred ||
    click?.page ||
    scroll?.page ||
    attention?.page || {
      docWidth: null,
      docHeight: null,
      viewportWidth: null,
      viewportHeight: null,
    }
  )
}

export function HeatmapStage({
  domain,
  path,
  mode,
  clickKind,
  device,
  click,
  scroll,
  attention,
  loading,
}: {
  domain: string
  path: string
  mode: HeatmapMode
  clickKind: ClickKind
  device: HeatmapDevice
  click?: ClickHeatmap
  scroll?: ScrollHeatmap
  attention?: AttentionHeatmap
  loading: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const frameReadyRef = useRef(false)
  const [stageWidth, setStageWidth] = useState(960)
  const [readyUrl, setReadyUrl] = useState<string | null>(null)
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null)
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(
    null
  )
  const [pinned, setPinned] = useState<{ x: number; y: number } | null>(null)

  const page = frameSize(mode, click, scroll, attention)
  const frameWidth = Math.max(320, page.viewportWidth || page.docWidth || 1280)
  const frameHeight = Math.max(
    640,
    page.docHeight || Math.round(frameWidth * 1.8)
  )
  const scale = Math.min(1, stageWidth / frameWidth)
  const scaledWidth = Math.round(frameWidth * scale)
  const scaledHeight = Math.round(frameHeight * scale)
  const previewUrl = pageUrl(domain, path || "/")
  const frameState =
    blockedUrl === previewUrl
      ? "blocked"
      : readyUrl === previewUrl
        ? "ready"
        : "loading"

  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    const sync = () => setStageWidth(node.clientWidth || 960)
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    frameReadyRef.current = false
    const timer = window.setTimeout(() => {
      if (!frameReadyRef.current) setBlockedUrl(previewUrl)
    }, 8000)
    return () => window.clearTimeout(timer)
  }, [previewUrl])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(scaledWidth * dpr)
    canvas.height = Math.round(scaledHeight * dpr)
    canvas.style.width = `${scaledWidth}px`
    canvas.style.height = `${scaledHeight}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, scaledWidth, scaledHeight)
    if (mode !== "click" || !click || click.grid.width === 0) return

    const visible = click.grid.cells
      .map((cell) => ({ cell, value: kindCount(cell, clickKind) }))
      .filter((row) => row.value > 0)
    const max = Math.max(0, ...visible.map((row) => row.value))
    if (max <= 0) return
    const cellW = scaledWidth / click.grid.width
    const cellH = scaledHeight / click.grid.height

    for (const { cell, value } of visible) {
      const weight = value / max
      const cx = cell.x * cellW + cellW / 2
      const cy = cell.y * cellH + cellH / 2
      const radius = (26 + weight * 42) * scale
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
      gradient.addColorStop(0, heatStop(weight, 0.55))
      gradient.addColorStop(0.45, heatStop(weight, 0.28))
      gradient.addColorStop(1, heatStop(weight, 0))
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()
    }

    if (pinned) {
      ctx.strokeStyle = getComputedStyle(canvas).color
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(pinned.x * scaledWidth, pinned.y * scaledHeight, 16 * scale, 0, Math.PI * 2)
      ctx.stroke()
    }
  }, [click, clickKind, mode, pinned, scale, scaledHeight, scaledWidth])

  function reveal(percent: number) {
    const scroller = scrollerRef.current
    if (!scroller) return
    const clamped = Math.min(100, Math.max(0, percent)) / 100
    const top =
      clamped * scroller.scrollHeight - scroller.clientHeight / 2
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    scroller.scrollTo({
      top: Math.min(maxScroll, Math.max(0, top)),
      behavior: "auto",
    })
  }

  useEffect(() => {
    if (mode !== "scroll" || scroll?.fold == null) return
    reveal(scroll.fold)
  }, [device, mode, path, scaledHeight, scroll?.fold])

  function onPoint(event: ReactMouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / Math.max(rect.width, 1)
    const y = (event.clientY - rect.top) / Math.max(rect.height, 1)
    const left = event.nativeEvent.offsetX
    const top = event.nativeEvent.offsetY
    if (mode === "scroll" && scroll && scroll.sessions > 0) {
      const depth = Math.min(100, Math.max(0, Math.round(y * 100)))
      const bucket = Math.min(100, Math.round(depth / 5) * 5)
      const row = scroll.distribution.find((item) => item.depth === bucket)
      const previous = scroll.distribution.find((item) => item.depth === bucket - 5)
      const reached = row ? Math.round(row.rate * 100) : 0
      const drop = previous && row ? Math.max(0, Math.round((previous.rate - row.rate) * 100)) : 0
      setTip({
        x: left,
        y: top,
        text: `${reached}% reached ${bucket}% of the page${drop ? ` · ${drop}% dropped off` : ""}`,
      })
      return
    }
    if (mode === "attention" && attention && attention.sessions > 0) {
      const index = Math.min(19, Math.max(0, Math.floor(y * 20)))
      const band = attention.bands[index]
      if (!band) {
        setTip(null)
        return
      }
      setTip({
        x: left,
        y: top,
        text: `${formatSpan(band.averageMs)} average · ${Math.round(band.share * 100)}% of the visit`,
      })
      return
    }
    if (mode === "click" && click) {
      const gx = Math.min(click.grid.width - 1, Math.max(0, Math.floor(x * click.grid.width)))
      const gy = Math.min(click.grid.height - 1, Math.max(0, Math.floor(y * click.grid.height)))
      let best: { value: number; dist: number } | null = null
      for (const cell of click.grid.cells) {
        const value = kindCount(cell, clickKind)
        if (value <= 0) continue
        const dist = Math.hypot(cell.x - gx, cell.y - gy)
        if (dist > 4) continue
        if (!best || dist < best.dist) best = { value, dist }
      }
      if (!best) {
        setTip(null)
        return
      }
      const total = click.counts?.[clickKind] || click.plotted || best.value
      const share = total > 0 ? Math.round((best.value / total) * 100) : 0
      setTip({
        x: left,
        y: top,
        text: `${best.value.toLocaleString()} clicks · ${share}%`,
      })
      return
    }
    setTip(null)
  }

  const scrollGradient =
    scroll && scroll.distribution.length > 0
      ? `linear-gradient(to bottom, ${scroll.distribution
          .map((row) => `${reachColor(row.rate, 0.78)} ${row.depth}%`)
          .join(", ")})`
      : "transparent"

  const attentionMax = Math.max(0, ...(attention?.bands.map((band) => band.share) ?? []))
  const attentionGradient =
    attention && attentionMax > 0
      ? `linear-gradient(to bottom, ${attention.bands
          .map((band) => {
            const start = band.depth
            const end = band.depth + 5
            const color = reachColor(band.share / attentionMax, 0.72)
            return `${color} ${start}%, ${color} ${end}%`
          })
          .join(", ")})`
      : "transparent"

  const clickTotal = click?.counts?.[clickKind] ?? 0
  const elements = (click?.elements ?? [])
    .map((row) => ({ row, value: kindCount(row, clickKind) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)

  const showList =
    mode === "click" ||
    (mode === "scroll" && !!scroll && scroll.sessions > 0) ||
    (mode === "attention" && !!attention && attention.sessions > 0)

  return (
    <>
    <div className="min-w-0">
      <div className="flex h-6 items-center justify-between gap-3 border-b border-border/60 px-3.5">
        <p
          className={`min-w-0 truncate text-xs ${frameState === "ready" ? "font-mono text-[12px] text-foreground" : "text-muted-foreground"}`}
          title={path || "/"}
        >
          {frameState === "blocked"
            ? "This page blocks embedding"
            : frameState === "ready"
              ? path || "/"
              : loading
                ? "Loading map…"
                : `Loading ${domain}…`}
        </p>
        <a
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Open
        </a>
      </div>

      <div ref={scrollerRef} className="max-h-[min(42vh,480px)] overflow-auto bg-muted/25">
        <div ref={stageRef} className="relative w-full px-3 py-3">
            <div
              className="relative mx-auto overflow-hidden bg-white"
              style={{ width: scaledWidth, height: scaledHeight }}
            >
              <iframe
                key={previewUrl}
                name="zani-heatmap"
                title={`Page preview for ${path}`}
                src={previewUrl}
                sandbox="allow-scripts allow-same-origin"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-white"
                style={{
                  width: frameWidth,
                  height: frameHeight,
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
                <div className="absolute inset-0 animate-pulse bg-muted" />
              ) : null}
              {mode === "scroll" && scroll && scroll.sessions > 0 ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{ background: scrollGradient, mixBlendMode: "multiply" }}
                />
              ) : null}
              {mode === "attention" && attention && attention.sessions > 0 ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: attentionGradient,
                    mixBlendMode: "multiply",
                  }}
                />
              ) : null}
              {mode === "scroll" && scroll?.fold != null ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 z-10"
                  style={{ top: `${scroll.fold}%` }}
                >
                  <div className="border-t border-foreground" />
                  <span className="absolute top-0 right-3 -translate-y-1/2 rounded-md bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background">
                    Average fold
                  </span>
                </div>
              ) : null}
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute left-0 top-0 text-foreground"
                aria-label={`${clickKindLabels[clickKind]} for ${path}`}
              />
              <div
                className="absolute inset-0 z-20"
                onMouseMove={onPoint}
                onMouseLeave={() => setTip(null)}
              />
              {tip ? (
                <div
                  className="pointer-events-none absolute z-30 max-w-56 rounded-md border border-border/70 bg-popover px-2 py-1 text-[11px] text-popover-foreground shadow-sm tabular-nums"
                  style={{
                    left: Math.min(tip.x + 12, scaledWidth - 180),
                    top: Math.max(8, tip.y - 28),
                  }}
                >
                  {tip.text}
                </div>
              ) : null}
              {mode === "click" && click && clickTotal === 0 && !loading ? (
                <p className="absolute inset-x-6 top-16 z-10 rounded-lg border border-border/70 bg-background/95 px-3 py-2 text-center text-[13px] text-muted-foreground">
                  No {clickKindLabels[clickKind].toLowerCase()} on this{" "}
                  {deviceLabels[device].toLowerCase()} page.
                </p>
              ) : null}
              {mode === "scroll" && scroll && scroll.sessions === 0 && !loading ? (
                <p className="absolute inset-x-6 top-16 z-10 rounded-lg border border-border/70 bg-background/95 px-3 py-2 text-center text-[13px] text-muted-foreground">
                  No scroll depth for this page yet.
                </p>
              ) : null}
              {mode === "attention" &&
              attention &&
              attention.sessions === 0 &&
              !loading ? (
                <p className="absolute inset-x-6 top-16 z-10 rounded-lg border border-border/70 bg-background/95 px-3 py-2 text-center text-[13px] text-muted-foreground">
                  Attention shows up after people spend time on the page with
                  the current script.
                </p>
              ) : null}
            </div>
          </div>
        </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-3 py-2">
        <p className="font-mono text-[12px] text-muted-foreground tabular-nums">
          {mode === "click" && click
            ? `${clickTotal.toLocaleString()} ${clickTotal === 1 ? "click" : "clicks"} · ${click.sessions.toLocaleString()} ${click.sessions === 1 ? "session" : "sessions"}`
            : mode === "scroll" && scroll
              ? `${scroll.sessions.toLocaleString()} ${scroll.sessions === 1 ? "session" : "sessions"} · median ${scroll.medianDepth ?? "—"}%`
              : mode === "attention" && attention
                ? `${attention.sessions.toLocaleString()} ${attention.sessions === 1 ? "session" : "sessions"} · ${attention.averageSessionMs == null ? "—" : formatSpan(attention.averageSessionMs)} average`
                : "—"}
        </p>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span>Low</span>
          <span
            aria-hidden
            className="h-1.5 w-24 rounded-full"
            style={{
              background:
                "linear-gradient(90deg, #2563eb 0%, #22c55e 38%, #eab308 68%, #ef4444 100%)",
            }}
          />
          <span>High</span>
        </div>
      </div>
    </div>

    {showList ? (
      <div className="border-t border-border/60 lg:col-span-2">
      {mode === "click" ? (
        <MetricList
          label="Element"
          valueLabel="Clicks"
          empty="No elements for this click type."
          onLeave={() => setPinned(null)}
          rows={elements.slice(0, 12).map(({ row, value }) => ({
            key: `${row.tag}:${row.id}:${row.label}:${row.cls}`,
            label: elementLabel(row),
            value: value.toLocaleString(),
            share: clickTotal > 0 ? value / clickTotal : 0,
            onEnter:
              row.x != null && row.y != null
                ? () => setPinned({ x: row.x!, y: row.y! })
                : undefined,
          }))}
        />
      ) : null}

      {mode === "scroll" && scroll && scroll.sessions > 0 ? (
        <MetricList
          label="Scrolled"
          valueLabel="Reached"
          empty="No scroll data."
          rows={scroll.distribution.map((row) => {
            const previous = scroll.distribution.find(
              (item) => item.depth === row.depth - 5
            )
            const drop =
              previous != null
                ? Math.max(0, Math.round((previous.rate - row.rate) * 100))
                : null
            return {
              key: String(row.depth),
              label: `${row.depth}%`,
              value: `${Math.round(row.rate * 100)}%${drop ? ` · ${drop}% left` : ""}`,
              share: row.rate,
              onClick: () => reveal(row.depth),
            }
          })}
        />
      ) : null}

      {mode === "attention" && attention && attention.sessions > 0 ? (
        <MetricList
          label="Depth"
          valueLabel="Time"
          empty="No attention data."
          rows={attention.bands.map((band) => ({
            key: String(band.depth),
            label: `${band.depth}%`,
            value: `${formatSpan(band.averageMs)} · ${Math.round(band.share * 100)}%`,
            share: band.share,
            onClick: () => reveal(band.depth),
          }))}
        />
      ) : null}
      </div>
    ) : null}
    </>
  )
}

function MetricList({
  label,
  valueLabel,
  rows,
  empty,
  onLeave,
}: {
  label: string
  valueLabel: string
  rows: Array<{
    key: string
    label: string
    value: string
    share: number
    onClick?: () => void
    onEnter?: () => void
  }>
  empty: string
  onLeave?: () => void
}) {
  if (rows.length === 0) {
    return (
      <p className="px-3 py-6 text-[13px] text-muted-foreground">
        {empty}
      </p>
    )
  }
  return (
    <div className="px-1.5 py-1.5" onMouseLeave={onLeave}>
      <div className="mb-1 flex h-6 items-center gap-3 border-b border-border/60 px-2 text-xs text-muted-foreground">
        <span className="flex-1">{label}</span>
        <span className="w-28 text-right">{valueLabel}</span>
      </div>
      <ul className="max-h-96 space-y-0.5 overflow-auto">
        {rows.map((row) => (
          <li key={row.key}>
            <button
              type="button"
              onClick={row.onClick}
              onMouseEnter={row.onEnter}
              title={row.label}
              className="relative flex h-[30px] w-full items-center gap-3 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 rounded-md bg-foreground/[0.06] transition-[width]"
                style={{ width: `${Math.max(0, Math.min(1, row.share)) * 100}%` }}
              />
              <span className="relative min-w-0 flex-1 truncate font-mono text-[12px]">
                {row.label}
              </span>
              <span className="relative w-28 shrink-0 text-right font-mono text-[12px] tabular-nums text-muted-foreground">
                {row.value}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
