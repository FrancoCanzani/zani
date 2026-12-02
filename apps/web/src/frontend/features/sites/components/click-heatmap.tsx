import { useEffect, useRef } from "react"

import type { ClickHeatmap } from "../api"

function heatColor(weight: number): string {
  const t = Math.min(1, Math.max(0, weight))
  const r = Math.round(255 * Math.min(1, t * 1.4))
  const g = Math.round(255 * Math.max(0, 1 - t * 1.2) * 0.55)
  const b = Math.round(40 + 80 * (1 - t))
  const a = 0.18 + t * 0.55
  return `rgba(${r},${g},${b},${a})`
}

export function ClickHeatmapCanvas({
  heatmap,
}: {
  heatmap: ClickHeatmap
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const cssWidth = canvas.clientWidth || 720
    const aspect =
      heatmap.page.docWidth && heatmap.page.docHeight
        ? heatmap.page.docHeight / heatmap.page.docWidth
        : heatmap.grid.height / heatmap.grid.width
    const uncapped = Math.max(320, Math.round(cssWidth * aspect))
    const cssHeight = Math.min(uncapped, Math.round(window.innerHeight * 0.7))
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(cssWidth * dpr)
    canvas.height = Math.round(cssHeight * dpr)
    canvas.style.height = `${cssHeight}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    ctx.fillStyle = "hsl(var(--muted) / 0.35)"
    ctx.fillRect(0, 0, cssWidth, cssHeight)

    // Page frame guides — safe preview without loading the live site.
    ctx.strokeStyle = "hsl(var(--border))"
    ctx.lineWidth = 1
    ctx.strokeRect(12, 12, cssWidth - 24, cssHeight - 24)
    ctx.fillStyle = "hsl(var(--muted-foreground) / 0.35)"
    ctx.font = "12px ui-sans-serif, system-ui, sans-serif"
    ctx.fillText(heatmap.path || "/", 20, 32)

    const cellW = (cssWidth - 24) / heatmap.grid.width
    const cellH = (cssHeight - 24) / heatmap.grid.height
    for (const cell of heatmap.grid.cells) {
      const x = 12 + cell.x * cellW
      const y = 12 + cell.y * cellH
      ctx.fillStyle = heatColor(cell.weight)
      ctx.beginPath()
      ctx.arc(
        x + cellW / 2,
        y + cellH / 2,
        Math.max(cellW, cellH) * (0.55 + cell.weight * 0.9),
        0,
        Math.PI * 2
      )
      ctx.fill()
    }
  }, [heatmap])

  return (
    <canvas
      ref={canvasRef}
      className="w-full rounded-xl border border-border/70 bg-muted/20"
      aria-label={`Click heatmap for ${heatmap.path}`}
    />
  )
}
