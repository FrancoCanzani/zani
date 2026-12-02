import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { formatRelative } from "@lib/utils"

import { rememberWriteKey } from "../lib/write-key"
import {
  playgroundSimulationQueryOptions,
  rerunPlaygroundSimulation,
  stopPlaygroundSimulation,
  type PlaygroundCheck,
  type PlaygroundSimulation,
  type PlaygroundTimelineEvent,
} from "../api"

const routeApi = getRouteApi("/_authed/$slug/$siteId/playground/$simulationId")

function formatTime(value: number | null | undefined) {
  if (!value) return "—"
  return new Date(value).toLocaleString()
}

function verdictTone(verdict: PlaygroundCheck["verdict"]) {
  switch (verdict) {
    case "passed":
      return "default" as const
    case "failed":
      return "destructive" as const
    case "warning":
      return "secondary" as const
    case "not_applicable":
      return "outline" as const
    default: {
      const exhaustive: never = verdict
      return exhaustive
    }
  }
}

function statusTone(status: PlaygroundSimulation["status"]) {
  switch (status) {
    case "completed":
      return "default" as const
    case "failed":
      return "destructive" as const
    case "running":
    case "queued":
      return "secondary" as const
    case "stopped":
      return "outline" as const
    default: {
      const exhaustive: never = status
      return exhaustive
    }
  }
}

function statusLabel(status: PlaygroundSimulation["status"]) {
  switch (status) {
    case "queued":
      return "Queued"
    case "running":
      return "Running"
    case "completed":
      return "Completed"
    case "failed":
      return "Failed"
    case "stopped":
      return "Stopped"
    default: {
      const exhaustive: never = status
      return exhaustive
    }
  }
}

function modeLabel(mode: PlaygroundSimulation["mode"]) {
  switch (mode) {
    case "human":
      return "Human"
    case "browser_agent":
      return "Browser agent"
    case "crawler":
      return "Crawler"
    case "server":
      return "Server"
    default: {
      const exhaustive: never = mode
      return exhaustive
    }
  }
}

function checkSummary(check: PlaygroundCheck) {
  switch (check.name) {
    case "minPageviews":
      return `Expected at least ${check.expected} pageviews, got ${check.actual}`
    case "minEvents":
      return `Expected at least ${check.expected} events, got ${check.actual}`
    case "hasJourney":
      return check.verdict === "passed"
        ? "Journey recorded"
        : `Expected a journey, got ${check.actual}`
    case "journeyCount":
      return `Expected ${check.expected} journeys, got ${check.actual}`
    case "eventNames":
      return check.verdict === "passed"
        ? "Expected events present"
        : `Missing events: ${check.actual.replace(/^missing:\s*/i, "")}`
    case "actorType":
      return `Expected actor ${check.expected}, got ${check.actual}`
    case "actorProvider":
      return `Expected provider ${check.expected}, got ${check.actual}`
    case "conversionEvent":
      return check.verdict === "passed"
        ? "Conversion recorded"
        : `Expected conversion ${check.expected}, got ${check.actual}`
    default:
      return `Expected ${check.expected}, got ${check.actual}`
  }
}

function liveViewSrc(simulation: PlaygroundSimulation) {
  if (simulation.liveViewUrl) return simulation.liveViewUrl
  if (typeof simulation.result?.liveViewUrl === "string") {
    return simulation.result.liveViewUrl
  }
  return null
}

export function PlaygroundDetailPage() {
  const { slug, siteId, simulationId } = routeApi.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(
    playgroundSimulationQueryOptions(slug, siteId, simulationId)
  )
  const simulation = data.simulation
  const [expanded, setExpanded] = useState<string | null>(null)
  const [showDiagnostics, setShowDiagnostics] = useState(false)

  const stop = useMutation({
    mutationFn: () => stopPlaygroundSimulation(slug, siteId, simulationId),
    onSuccess: async () => {
      toast.message("Stop requested")
      await queryClient.invalidateQueries({
        queryKey: ["playground-simulation", slug, siteId, simulationId],
      })
    },
    onError: (error) => toast.error(error.message),
  })

  const rerun = useMutation({
    mutationFn: () => rerunPlaygroundSimulation(slug, siteId, simulationId),
    onSuccess: async (result) => {
      if (result.writeKey) {
        rememberWriteKey(result.simulation.siteId, result.writeKey)
      }
      toast.success("Started a new run")
      await queryClient.invalidateQueries({
        queryKey: ["playground-simulations", slug, siteId],
      })
      await navigate({
        to: "/$slug/$siteId/playground/$simulationId",
        params: {
          slug,
          siteId,
          simulationId: result.simulation.id,
        },
      })
    },
    onError: (error) => toast.error(error.message),
  })

  const checks = simulation.result?.checks ?? []
  const failedChecks = checks.filter((check) => check.verdict === "failed")
  const diagnostics =
    simulation.diagnostics.length > 0
      ? simulation.diagnostics
      : (simulation.result?.diagnostics ?? [])
  const steps =
    simulation.steps && simulation.steps.length > 0
      ? simulation.steps
      : (simulation.result?.steps ?? [])
  const events =
    simulation.result?.eventsGenerated ?? simulation.eventsGenerated
  const isLive =
    simulation.status === "queued" || simulation.status === "running"
  const isBrowserMode =
    simulation.mode === "human" || simulation.mode === "browser_agent"
  const liveUrl = liveViewSrc(simulation)
  const showLiveView = Boolean(liveUrl) && (isLive || isBrowserMode)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            {modeLabel(simulation.mode)} · {formatRelative(simulation.createdAt)}
          </p>
          <h1 className="text-xl font-semibold tracking-tight">
            {simulation.scenarioName}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusTone(simulation.status)}>
              {statusLabel(simulation.status)}
            </Badge>
            {simulation.currentAction && isLive ? (
              <span className="text-sm text-muted-foreground">
                {simulation.currentAction}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/$slug/$siteId/playground" params={{ slug, siteId }}>
              All simulations
            </Link>
          </Button>
          {isBrowserMode ? (
            <Button asChild variant="outline" size="sm">
              <Link
                to="/$slug/$siteId/replay"
                params={{ slug, siteId }}
                search={{ simulationId }}
              >
                Replay
              </Link>
            </Button>
          ) : null}
          {isLive ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={stop.isPending}
              onClick={() => stop.mutate()}
            >
              Stop
            </Button>
          ) : null}
          {(simulation.status === "completed" ||
            simulation.status === "failed" ||
            simulation.status === "stopped") && (
            <Button
              type="button"
              size="sm"
              disabled={rerun.isPending}
              onClick={() => rerun.mutate()}
            >
              Rerun
            </Button>
          )}
        </div>
      </div>

      {showLiveView && liveUrl ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium">
              {isLive ? "Live View" : "Last Live View"}
            </h2>
            <Button asChild size="sm" variant="outline">
              <a href={liveUrl} target="_blank" rel="noreferrer">
                Open in new tab
              </a>
            </Button>
          </div>
          <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/20">
            <iframe
              title="Browser Run Live View"
              src={liveUrl}
              className="aspect-video w-full bg-black"
              allow="clipboard-read; clipboard-write"
            />
          </div>
          {isLive ? (
            <p className="text-xs text-muted-foreground">
              Read-only view of the Cloudflare Browser Run session.
            </p>
          ) : null}
        </section>
      ) : isBrowserMode && isLive ? (
        <section className="rounded-lg border border-dashed border-border/70 px-4 py-8 text-center">
          <p className="text-sm font-medium">Starting browser…</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Live View appears here once the Browser Run session is ready.
          </p>
        </section>
      ) : null}

      <section className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
        <span>
          {events} event{events === 1 ? "" : "s"}
        </span>
        <span>
          {simulation.result?.pageviews ?? simulation.pageviews ?? 0} pageviews
        </span>
        <span>
          {simulation.result?.journeys ?? simulation.journeys ?? 0} journeys
        </span>
        <CopyId value={simulation.id} />
        {events > 0 ? (
          <>
            <Button asChild size="xs" variant="ghost">
              <Link
                to="/$slug/$siteId/activity"
                params={{ slug, siteId }}
                search={(prev) => ({
                  ...prev,
                  simulation_id: simulation.id,
                  simulated: true,
                  bots: true,
                })}
              >
                Activity
              </Link>
            </Button>
            <Button asChild size="xs" variant="ghost">
              <Link
                to="/$slug/$siteId/replay"
                params={{ slug, siteId }}
                search={(prev) => ({
                  ...prev,
                  simulationId: simulation.id,
                })}
              >
                Replay
              </Link>
            </Button>
            <Button asChild size="xs" variant="ghost">
              <Link
                to="/$slug/$siteId/heatmaps"
                params={{ slug, siteId }}
                search={(prev) => ({
                  ...prev,
                  simulation_id: simulation.id,
                  simulated: true,
                })}
              >
                Heatmaps
              </Link>
            </Button>
          </>
        ) : !isLive ? (
          <span className="text-xs">
            No events were collected for this run.
          </span>
        ) : null}
      </section>

      {failedChecks.length > 0 || simulation.errors.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">What was expected</h2>
          {failedChecks.length > 0 ? (
            <ul className="space-y-2">
              {failedChecks.map((check) => (
                <li
                  key={check.name}
                  className="rounded-lg border border-destructive/30 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>{checkSummary(check)}</p>
                    <Badge variant={verdictTone(check.verdict)}>
                      {check.verdict}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {simulation.errors.length > 0 ? (
            <div className="rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive">
              {simulation.errors.join(" · ")}
            </div>
          ) : null}
        </section>
      ) : checks.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">Checks</h2>
          <ul className="space-y-2">
            {checks.map((check) => (
              <li
                key={check.name}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm"
              >
                <p>{checkSummary(check)}</p>
                <Badge variant={verdictTone(check.verdict)}>
                  {check.verdict}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : isLive ? (
        <p className="text-sm text-muted-foreground">
          Checks appear after the run finishes.
        </p>
      ) : null}

      {steps.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">Steps</h2>
          <ol className="space-y-1.5">
            {steps.map((step, index) => {
              const active =
                isLive && index === steps.length - 1 && Boolean(simulation.currentAction)
              return (
                <li
                  key={`${index}-${step}`}
                  className={
                    active
                      ? "rounded-md bg-muted/50 px-3 py-1.5 text-sm font-medium"
                      : "px-3 py-1 text-sm text-muted-foreground"
                  }
                >
                  <span className="mr-2 text-xs text-muted-foreground/80">
                    {index + 1}.
                  </span>
                  {step}
                </li>
              )
            })}
          </ol>
        </section>
      ) : null}

      <section className="space-y-3">
        <button
          type="button"
          className="text-sm font-medium underline-offset-2 hover:underline"
          onClick={() => setShowDiagnostics((open) => !open)}
        >
          {showDiagnostics ? "Hide diagnostics" : "Show diagnostics"}
          {diagnostics.length > 0 ? ` (${diagnostics.length})` : ""}
        </button>
        {showDiagnostics ? (
          diagnostics.length === 0 ? (
            <p className="text-sm text-muted-foreground">No diagnostics.</p>
          ) : (
            <ul className="space-y-2">
              {diagnostics.map((row, index) => (
                <li
                  key={`${row.stage}-${index}`}
                  className="rounded-lg border border-border/70 px-3 py-2 text-sm"
                >
                  <p className="font-medium">
                    {row.stage} · {row.level}
                  </p>
                  <p className="text-muted-foreground">{row.message}</p>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </section>

      {data.timeline.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">
            Collected events ({data.timeline.length})
          </h2>
          <ul className="space-y-2">
            {data.timeline.map((event) => (
              <TimelineRow
                key={event.id}
                event={event}
                expanded={expanded === event.id}
                onToggle={() =>
                  setExpanded((current) =>
                    current === event.id ? null : event.id
                  )
                }
              />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-3 text-xs text-muted-foreground sm:grid-cols-3">
        <Meta label="Started">{formatTime(simulation.startedAt)}</Meta>
        <Meta label="Completed">{formatTime(simulation.completedAt)}</Meta>
        <Meta label="Target">{data.site.domain}</Meta>
      </section>
    </div>
  )
}

function CopyId({ value }: { value: string }) {
  return (
    <button
      type="button"
      className="text-xs underline-offset-2 hover:underline"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        toast.success("Simulation id copied")
      }}
    >
      Copy id
    </button>
  )
}

function Meta({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground/80">
        {label}
      </p>
      <div className="mt-1 text-sm text-foreground">{children}</div>
    </div>
  )
}

function TimelineRow({
  event,
  expanded,
  onToggle,
}: {
  event: PlaygroundTimelineEvent
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <li className="rounded-lg border border-border/70">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start justify-between gap-3 px-3 py-2 text-left"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">
            {event.name}{" "}
            <span className="font-normal text-muted-foreground">
              {event.path}
            </span>
          </p>
          <p className="text-xs text-muted-foreground">
            {formatTime(event.timestamp)} · {event.actorType}
            {event.actorProvider ? `/${event.actorProvider}` : ""}
          </p>
        </div>
        <span className="text-xs text-muted-foreground">
          {expanded ? "Hide" : "Expand"}
        </span>
      </button>
      {expanded ? (
        <div className="space-y-2 border-t border-border/60 px-3 py-2 text-xs">
          <p>
            session {event.sessionId || "—"} · journey {event.journeyId || "—"}{" "}
            · task {event.taskId || "—"} · kind {event.sessionKind}
          </p>
          <p>
            visitor {event.visitorId} · {event.browser}/{event.os}/
            {event.device}
          </p>
          {event.properties.length > 0 ? (
            <ul className="space-y-1">
              {event.properties.map((prop) => (
                <li key={`${event.id}-${prop.key}`}>
                  <span className="font-mono">{prop.key}</span>={prop.value}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No event properties.</p>
          )}
        </div>
      ) : null}
    </li>
  )
}
