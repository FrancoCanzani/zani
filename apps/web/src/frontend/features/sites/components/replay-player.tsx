import { Replayer } from "@rrweb/replay"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import { Button } from "@components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/ui/select"

import { fetchRecordingEvents, type SessionRecording } from "../api"
import { recordingStatusLabel } from "../lib/recording-status"

import "@rrweb/replay/dist/style.css"

function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, "0")}`
}

export function ReplayPlayer({
  slug,
  siteId,
  recording,
}: {
  slug: string
  siteId: string
  recording: SessionRecording
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Replayer | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "error">(
    "loading"
  )
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState("1")
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [markers, setMarkers] = useState<Array<{ time: number; label: string }>>(
    []
  )

  const teardown = useEffectEvent(() => {
    playerRef.current?.pause()
    playerRef.current = null
    if (frameRef.current) frameRef.current.replaceChildren()
  })

  const fitPlayer = useEffectEvent(() => {
    const stage = stageRef.current
    const frame = frameRef.current
    const player = playerRef.current
    if (!stage || !frame || !player) return

    const meta = player.getMetaData() as { width?: number; height?: number }
    const iframe = frame.querySelector("iframe")
    const rawWidth =
      meta.width ||
      iframe?.offsetWidth ||
      Number.parseInt(iframe?.style.width || "", 10) ||
      1280
    const rawHeight =
      meta.height ||
      iframe?.offsetHeight ||
      Number.parseInt(iframe?.style.height || "", 10) ||
      720
    const scale = Math.min(1, stage.clientWidth / Math.max(rawWidth, 1))
    frame.style.width = `${rawWidth}px`
    frame.style.height = `${rawHeight}px`
    frame.style.transform = `scale(${scale})`
    frame.style.transformOrigin = "top left"
    stage.style.height = `${Math.max(280, Math.round(rawHeight * scale))}px`
  })

  useEffect(() => {
    let cancelled = false
    teardown()

    void (async () => {
      try {
        const events = await fetchRecordingEvents(slug, siteId, recording.id)
        if (cancelled) return
        if (!Array.isArray(events) || events.length === 0) {
          setStatus("empty")
          return
        }
        if (!frameRef.current) return
        const player = new Replayer(events as never, {
          root: frameRef.current,
          skipInactive: true,
          showWarning: false,
          showDebug: false,
          mouseTail: false,
          UNSAFE_replayCanvas: false,
        })
        playerRef.current = player
        const meta = player.getMetaData()
        setDuration(
          Math.max(meta.totalTime || 0, recording.durationMs || 0)
        )
        const nextMarkers: Array<{ time: number; label: string }> = []
        for (const event of events as Array<{
          type?: number
          timestamp?: number
          data?: { href?: string; tag?: string }
        }>) {
          if (event.type === 4 && event.data?.href) {
            try {
              const path = new URL(event.data.href).pathname
              nextMarkers.push({
                time:
                  (event.timestamp || 0) -
                  (events[0] as { timestamp: number }).timestamp,
                label: path,
              })
            } catch {
              // ignore bad navigation payloads
            }
          }
        }
        setMarkers(nextMarkers.slice(0, 40))
        player.on("finish", () => setPlaying(false))
        player.on("resize", () => fitPlayer())
        setStatus("ready")
        requestAnimationFrame(() => fitPlayer())
      } catch {
        if (!cancelled) setStatus("error")
      }
    })()

    return () => {
      cancelled = true
      teardown()
    }
  }, [recording.id, siteId, slug, recording.durationMs])

  useEffect(() => {
    if (status !== "ready") return
    const timer = setInterval(() => {
      const player = playerRef.current
      if (!player) return
      setCurrent(player.getCurrentTime())
    }, 250)
    return () => clearInterval(timer)
  }, [status])

  useEffect(() => {
    if (status !== "ready") return
    const stage = stageRef.current
    if (!stage) return
    const observer = new ResizeObserver(() => fitPlayer())
    observer.observe(stage)
    return () => observer.disconnect()
  }, [status])

  const togglePlay = () => {
    const player = playerRef.current
    if (!player) return
    if (playing) {
      player.pause()
      setPlaying(false)
      return
    }
    player.play(player.getCurrentTime())
    setPlaying(true)
  }

  const seek = (value: number) => {
    const player = playerRef.current
    if (!player) return
    player.pause()
    setPlaying(false)
    player.play(value)
    player.pause()
    setCurrent(value)
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-border/70 bg-muted/20">
        <div
          ref={stageRef}
          className="relative w-full overflow-hidden bg-black/[0.03] sm:min-h-[360px]"
        >
          <div ref={frameRef} className="absolute left-0 top-0" />
        </div>
      </div>

      {status === "loading" ? (
        <p className="text-sm text-muted-foreground">Loading recording…</p>
      ) : null}
      {status === "empty" ? (
        <p className="text-sm text-muted-foreground">
          No replay events are available for this recording yet.
        </p>
      ) : null}
      {status === "error" ? (
        <p className="text-sm text-muted-foreground">
          Could not load this recording.
        </p>
      ) : null}

      {status === "ready" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={togglePlay}>
              {playing ? "Pause" : "Play"}
            </Button>
            <Select
              value={speed}
              onValueChange={(value) => {
                setSpeed(value)
                playerRef.current?.setConfig({ speed: Number(value) })
              }}
            >
              <SelectTrigger size="sm" className="w-[96px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0.5">0.5×</SelectItem>
                <SelectItem value="1">1×</SelectItem>
                <SelectItem value="2">2×</SelectItem>
                <SelectItem value="4">4×</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">
              {formatClock(current)} / {formatClock(duration)}
            </p>
            {recording.status !== "completed" ? (
              <span className="rounded-full border border-border/70 px-2 py-0.5 text-[12px] text-muted-foreground">
                {recordingStatusLabel(recording.status)}
              </span>
            ) : null}
          </div>
          <input
            aria-label="Seek"
            type="range"
            min={0}
            max={Math.max(duration, 1)}
            value={Math.min(current, duration)}
            onChange={(event) => seek(Number(event.target.value))}
            className="w-full accent-foreground"
          />
          {markers.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[12px] font-medium text-muted-foreground">
                Navigation
              </p>
              <div className="flex flex-wrap gap-1.5">
                {markers.map((marker) => (
                  <button
                    key={`${marker.time}-${marker.label}`}
                    type="button"
                    className="rounded-full border border-border/70 px-2 py-0.5 text-[12px] hover:bg-foreground/5"
                    onClick={() => seek(marker.time)}
                  >
                    {marker.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
