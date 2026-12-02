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

import {
  playgroundSimulationQueryOptions,
  rerunPlaygroundSimulation,
  stopPlaygroundSimulation,
  type PlaygroundCheck,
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

function statusTone(status: string) {
  switch (status) {
    case "completed":
      return "default" as const
    case "failed":
      return "destructive" as const
    case "running":
    case "queued":
      return "secondary" as const
    default:
      return "outline" as const
  }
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
  const diagnostics =
    simulation.diagnostics.length > 0
      ? simulation.diagnostics
      : (simulation.result?.diagnostics ?? [])

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Simulation detail</p>
          <h1 className="text-xl font-semibold tracking-tight">
            {simulation.scenarioName}
          </h1>
          <p className="font-mono text-[11px] text-muted-foreground">
            {simulation.id}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/$slug/$siteId/playground" params={{ slug, siteId }}>
              All simulations
            </Link>
          </Button>
          {(simulation.mode === "human" ||
            simulation.mode === "browser_agent") && (
            <Button asChild variant="outline" size="sm">
              <Link
                to="/$slug/$siteId/replay"
                params={{ slug, siteId }}
                search={{ simulationId }}
              >
                Replay
              </Link>
            </Button>
          )}
          {(simulation.status === "queued" ||
            simulation.status === "running") && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={stop.isPending}
              onClick={() => stop.mutate()}
            >
              Stop
            </Button>
          )}
          {(simulation.status === "completed" ||
            simulation.status === "failed" ||
            simulation.status === "stopped") && (
            <Button
              type="button"
              size="sm"
              disabled={rerun.isPending}
              onClick={() => rerun.mutate()}
            >
              Rerun scenario
            </Button>
          )}
        </div>
      </div>

      {(simulation.liveViewUrl || simulation.result?.liveViewUrl) &&
      (simulation.status === "queued" || simulation.status === "running") ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium">Live View</h2>
            <Button asChild size="sm" variant="outline">
              <a
                href={
                  simulation.liveViewUrl ||
                  (typeof simulation.result?.liveViewUrl === "string"
                    ? simulation.result.liveViewUrl
                    : "#")
                }
                target="_blank"
                rel="noreferrer"
              >
                Open in new tab
              </a>
            </Button>
          </div>
          <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/20">
            <iframe
              title="Browser Run Live View"
              src={
                simulation.liveViewUrl ||
                (typeof simulation.result?.liveViewUrl === "string"
                  ? simulation.result.liveViewUrl
                  : undefined)
              }
              className="aspect-video w-full bg-black"
              allow="clipboard-read; clipboard-write"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Read-only view of the Cloudflare Browser Run session driving this
            scenario.
          </p>
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Meta label="Status">
          <Badge variant={statusTone(simulation.status)}>
            {simulation.status}
          </Badge>
        </Meta>
        <Meta label="Mode">{simulation.mode}</Meta>
        <Meta label="Target">{data.site.domain}</Meta>
        <Meta label="Actor">
          {simulation.result?.actorType || simulation.actorType || "—"}
        </Meta>
        <Meta label="Provider">
          {simulation.result?.actorProvider ||
            simulation.actorProvider ||
            "—"}
        </Meta>
        <Meta label="Current action">
          {simulation.currentAction || "—"}
        </Meta>
        <Meta label="Events">
          {simulation.result?.eventsGenerated ?? simulation.eventsGenerated}
        </Meta>
        <Meta label="Pageviews">
          {simulation.result?.pageviews ?? simulation.pageviews ?? "—"}
        </Meta>
        <Meta label="Journeys">
          {simulation.result?.journeys ?? simulation.journeys ?? "—"}
        </Meta>
        <Meta label="Started">{formatTime(simulation.startedAt)}</Meta>
        <Meta label="Completed">{formatTime(simulation.completedAt)}</Meta>
        <Meta label="Created">{formatTime(simulation.createdAt)}</Meta>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Expected vs actual</h2>
          <div className="flex flex-wrap gap-2">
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
                Open in Activity
              </Link>
            </Button>
            <Button asChild size="xs" variant="ghost">
              <Link
                to="/$slug/$siteId/actors"
                params={{ slug, siteId }}
                search={(prev) => ({
                  ...prev,
                  simulation_id: simulation.id,
                  simulated: true,
                  bots: true,
                })}
              >
                Open in Actors
              </Link>
            </Button>
          </div>
        </div>
        {checks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Checks appear after the run finishes.
          </p>
        ) : (
          <ul className="space-y-2">
            {checks.map((check) => (
              <li
                key={check.name}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium">{check.name}</p>
                  <p className="text-xs text-muted-foreground">
                    expected {check.expected} · actual {check.actual}
                  </p>
                </div>
                <Badge variant={verdictTone(check.verdict)}>
                  {check.verdict}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Diagnostics</h2>
        {diagnostics.length === 0 ? (
          <p className="text-sm text-muted-foreground">No diagnostics yet.</p>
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
        )}
        {simulation.errors.length > 0 ? (
          <div className="rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive">
            {simulation.errors.join(" · ")}
          </div>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">
          Event timeline ({data.timeline.length})
        </h2>
        {data.timeline.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No stored events for this simulation yet.
          </p>
        ) : (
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
        )}
      </section>
    </div>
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
    <div className="rounded-lg border border-border/70 px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <div className="mt-1 text-sm">{children}</div>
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
            {event.actorProvider ? `/${event.actorProvider}` : ""} ·{" "}
            {event.ingestChannel} · {event.collectionStatus}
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
          <pre className="overflow-x-auto rounded-md bg-muted/40 p-2 font-mono text-[11px]">
            {JSON.stringify(event, null, 2)}
          </pre>
        </div>
      ) : null}
    </li>
  )
}
