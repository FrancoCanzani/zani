import { Replayer } from "@rrweb/replay"
import { useQuery } from "@tanstack/react-query"
import { PauseIcon, PlayIcon } from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react"

import { Segmented } from "@components/segmented"
import { Button } from "@components/ui/button"

import { recordingEventsQueryOptions, type SessionRecording } from "../api"
import { ReplayStageSkeleton } from "./skeletons"

import "@rrweb/replay/dist/style.css"

const speeds = ["1", "2", "4"] as const
type Speed = (typeof speeds)[number]
const speedLabels: Record<Speed, string> = {
  "1": "1×",
  "2": "2×",
  "4": "4×",
}

function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, "0")}`
}

function playhead(player: Replayer) {
  const time = player.getCurrentTime()
  if (!Number.isFinite(time) || time < 0) return 0
  return time
}

export function ReplayPlayer({
  slug,
  siteId,
  recording,
  onDelete,
}: {
  slug: string
  siteId: string
  recording: SessionRecording
  onDelete: ReactNode
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Replayer | null>(null)
  const [ready, setReady] = useState(false)
  const [playerError, setPlayerError] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<Speed>("1")
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [markers, setMarkers] = useState<Array<{ time: number; label: string }>>(
    []
  )
  const still = ready && duration < 500

  const eventsQuery = useQuery(
    recordingEventsQueryOptions(
      slug,
      siteId,
      recording.id,
      recording.status === "completed"
    )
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
    stage.style.height = `${Math.max(320, Math.round(rawHeight * scale))}px`
  })

  useEffect(() => {
    const events = eventsQuery.data
    if (!events || events.length === 0 || !frameRef.current) return
    teardown()
    setPlayerError(false)

    try {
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
      setDuration(Math.max(0, meta.totalTime || 0))
      const nextMarkers: Array<{ time: number; label: string }> = []
      const firstTimestamp = (events[0] as { timestamp: number }).timestamp
      for (const event of events as Array<{
        type?: number
        timestamp?: number
        data?: { href?: string }
      }>) {
        if (event.type !== 4 || !event.data?.href) continue
        try {
          const path = new URL(event.data.href).pathname || "/"
          const time = (event.timestamp || 0) - firstTimestamp
          const previous = nextMarkers[nextMarkers.length - 1]
          if (previous?.label === path) continue
          nextMarkers.push({ time, label: path })
        } catch {
          // ignore bad navigation payloads
        }
      }
      setMarkers(nextMarkers.slice(0, 40))
      player.on("finish", () => setPlaying(false))
      player.on("resize", () => fitPlayer())
      setReady(true)
      setCurrent(0)
      setPlaying(false)
      requestAnimationFrame(() => fitPlayer())
    } catch {
      setReady(false)
      setPlayerError(true)
    }

    return () => {
      setReady(false)
      teardown()
    }
  }, [eventsQuery.data])

  useEffect(() => {
    if (!ready) return
    const timer = setInterval(() => {
      const player = playerRef.current
      if (!player) return
      setCurrent(playhead(player))
      setPlaying(player.isPlaying())
    }, 200)
    return () => clearInterval(timer)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const stage = stageRef.current
    if (!stage) return
    const observer = new ResizeObserver(() => fitPlayer())
    observer.observe(stage)
    return () => observer.disconnect()
  }, [ready])

  function togglePlay() {
    const player = playerRef.current
    if (!player || still) return
    if (player.isPlaying()) {
      player.pause()
      setPlaying(false)
      setCurrent(playhead(player))
      return
    }
    const total = player.getMetaData().totalTime
    let at = playhead(player)
    if (at >= total - 80) at = 0
    player.play(at)
    setPlaying(true)
  }

  function seek(value: number) {
    const player = playerRef.current
    if (!player || still) return
    const clamped = Math.max(0, Math.min(duration, value))
    player.pause(clamped)
    setPlaying(false)
    setCurrent(clamped)
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement | null
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.tagName === "BUTTON" ||
        target.tagName === "A" ||
        target.isContentEditable)
    ) {
      return
    }
    if (event.code === "Space") {
      event.preventDefault()
      togglePlay()
    } else if (event.code === "ArrowLeft") {
      event.preventDefault()
      seek(current - 10_000)
    } else if (event.code === "ArrowRight") {
      event.preventDefault()
      seek(current + 10_000)
    }
  })

  useEffect(() => {
    if (!ready || still) return
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [ready, still])

  if (eventsQuery.isPending) {
    return <ReplayStageSkeleton />
  }

  const empty = Array.isArray(eventsQuery.data) && eventsQuery.data.length === 0
  const failed = eventsQuery.isError || playerError

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div
        ref={stageRef}
        className="relative min-h-80 w-full overflow-hidden bg-muted/30"
      >
        <div ref={frameRef} className="absolute top-0 left-0" />
      </div>

      {empty ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          No replay events were stored for this visit.
        </p>
      ) : null}
      {failed ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          Could not load this recording.
        </p>
      ) : null}

      {ready ? (
        <>
          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 px-3 py-2">
            <Button
              type="button"
              size="icon-xs"
              variant="outline"
              aria-label={playing ? "Pause" : "Play"}
              disabled={still}
              onClick={togglePlay}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </Button>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {still
                ? "One frame"
                : `${formatClock(current)} / ${formatClock(duration)}`}
            </span>
            {still ? null : (
              <Segmented
                label="Playback speed"
                options={speeds}
                value={speed}
                labels={speedLabels}
                onChange={(next) => {
                  setSpeed(next)
                  playerRef.current?.setConfig({ speed: Number(next) })
                }}
              />
            )}
            <div className="ml-auto">{onDelete}</div>
          </div>
          {still ? (
            <p className="px-3 pb-3 text-xs text-muted-foreground">
              This visit ended before more of the page was captured.
            </p>
          ) : (
            <div className="px-3 pb-3">
              <input
                aria-label="Seek"
                type="range"
                min={0}
                max={Math.max(duration, 1)}
                value={Math.min(current, duration)}
                onChange={(event) => seek(Number(event.target.value))}
                className="w-full accent-foreground"
              />
            </div>
          )}
          {markers.length > 0 ? (
            <div className="border-t border-border/60 px-4 pt-3 pb-4">
              <h2 className="text-[15px] font-normal tracking-tight">Pages</h2>
              <ul className="mt-2 space-y-0.5">
                {markers.map((marker) => (
                  <li key={`${marker.time}-${marker.label}`}>
                    <button
                      type="button"
                      onClick={() => seek(marker.time)}
                      className="flex h-[30px] w-full items-center gap-3 rounded-md px-2 text-left text-[13px] hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span className="min-w-0 flex-1 truncate font-mono">
                        {marker.label}
                      </span>
                      <span className="w-16 text-right font-mono text-xs text-muted-foreground tabular-nums">
                        {formatClock(marker.time)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
