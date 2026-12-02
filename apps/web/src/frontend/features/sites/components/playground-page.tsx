import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/ui/select"
import { workspaceQueryOptions } from "@features/workspaces/api"
import { formatRelative } from "@lib/utils"

import { rememberWriteKey } from "../lib/write-key"
import {
  matchSite,
  playgroundScenariosQueryOptions,
  playgroundSimulationsQueryOptions,
  sitesQueryOptions,
  startPlaygroundSimulation,
  stopPlaygroundSimulation,
  type PlaygroundScenario,
  type PlaygroundSimulation,
} from "../api"

const routeApi = getRouteApi("/_authed/$slug/$siteId/playground")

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

function modeLabel(mode: PlaygroundScenario["mode"]) {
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

export function PlaygroundPage() {
  const { slug, siteId } = routeApi.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: sitesData } = useSuspenseQuery(sitesQueryOptions(slug))
  useSuspenseQuery(workspaceQueryOptions(slug))
  const site = matchSite(sitesData.sites, siteId)
  const scenariosQuery = useQuery(playgroundScenariosQueryOptions(slug, siteId))
  const simulationsQuery = useQuery(
    playgroundSimulationsQueryOptions(slug, siteId)
  )

  const scenarios = useMemo(
    () => scenariosQuery.data?.scenarios ?? [],
    [scenariosQuery.data?.scenarios]
  )
  const simulations = simulationsQuery.data?.simulations ?? []
  const [scenarioId, setScenarioId] = useState("")

  const effectiveScenarioId = scenarioId || scenarios[0]?.id || ""
  const selected = useMemo(
    () => scenarios.find((row) => row.id === effectiveScenarioId) ?? null,
    [scenarios, effectiveScenarioId]
  )

  const start = useMutation({
    mutationFn: () =>
      startPlaygroundSimulation(slug, siteId, {
        scenarioId: effectiveScenarioId,
        runs: 1,
        speedMs: 250,
      }),
    onSuccess: async (result) => {
      if (result.writeKey) {
        rememberWriteKey(site?.id ?? result.simulation.siteId, result.writeKey)
      }
      toast.success(`Running ${result.simulation.scenarioName}`)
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

  const stop = useMutation({
    mutationFn: (simulationId: string) =>
      stopPlaygroundSimulation(slug, siteId, simulationId),
    onSuccess: async () => {
      toast.message("Stop requested")
      await queryClient.invalidateQueries({
        queryKey: ["playground-simulations", slug, siteId],
      })
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 pb-16">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">
            Agent Playground
          </h1>
          <Button asChild variant="outline" size="sm">
            <Link to="/$slug/$siteId" params={{ slug, siteId }}>
              Back to traffic
            </Link>
          </Button>
        </div>
        <p className="max-w-xl text-sm text-muted-foreground">
          Pick a scenario and run it. Browser modes open a live view
          automatically — no domain setup, demo URL, or local runner.
        </p>
      </div>

      <section className="space-y-4 rounded-xl border border-border/70 p-5">
        <FieldGroup>
          <Field>
            <FieldLabel>Scenario</FieldLabel>
            <Select
              value={effectiveScenarioId}
              onValueChange={setScenarioId}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose a scenario" />
              </SelectTrigger>
              <SelectContent>
                {scenarios.map((scenario) => (
                  <SelectItem key={scenario.id} value={scenario.id}>
                    {scenario.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {selected ? (
            <p className="text-sm text-muted-foreground">
              {selected.description}
            </p>
          ) : null}
        </FieldGroup>
        <Button
          type="button"
          size="lg"
          className="w-full sm:w-auto"
          disabled={
            !effectiveScenarioId || start.isPending || site?.revokedAt != null
          }
          onClick={() => start.mutate()}
        >
          {start.isPending ? "Starting…" : "Run scenario"}
        </Button>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Recent runs</h2>
        {simulations.length === 0 ? (
          <p className="text-sm text-muted-foreground">No runs yet.</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-lg border border-border/70">
            {simulations.map((row) => {
              const events =
                row.result?.eventsGenerated ?? row.eventsGenerated
              const isLive =
                row.status === "queued" || row.status === "running"
              return (
                <li key={row.id}>
                  <div
                    role="link"
                    tabIndex={0}
                    className="flex cursor-pointer items-start justify-between gap-3 px-3 py-3 hover:bg-muted/40"
                    onClick={() =>
                      void navigate({
                        to: "/$slug/$siteId/playground/$simulationId",
                        params: {
                          slug,
                          siteId,
                          simulationId: row.id,
                        },
                      })
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        void navigate({
                          to: "/$slug/$siteId/playground/$simulationId",
                          params: {
                            slug,
                            siteId,
                            simulationId: row.id,
                          },
                        })
                      }
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-medium">
                        {row.scenarioName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {modeLabel(row.mode)} · {events} event
                        {events === 1 ? "" : "s"} ·{" "}
                        {formatRelative(row.createdAt)}
                      </p>
                      {isLive && row.currentAction ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {row.currentAction}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <Badge variant={statusTone(row.status)}>
                        {statusLabel(row.status)}
                      </Badge>
                      {isLive ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={stop.isPending}
                          onClick={(event) => {
                            event.stopPropagation()
                            stop.mutate(row.id)
                          }}
                        >
                          Stop
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
