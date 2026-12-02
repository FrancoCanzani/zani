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
import { Input } from "@components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/ui/select"
import { workspaceQueryOptions } from "@features/workspaces/api"

import { readWriteKey } from "../lib/write-key"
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

function runnerCommand(input: {
  apiOrigin: string
  siteId: string
  simulationId: string
  token: string
  baseUrl: string
}) {
  const collectRewrite = `${input.apiOrigin}/api/v1/collect`
  return `bun run --cwd apps/playground start -- --api=${input.apiOrigin} --site=${input.siteId} --simulation=${input.simulationId} --token=${input.token} --base-url=${input.baseUrl} --collect-rewrite=${collectRewrite}`
}

function defaultDemoBaseUrl() {
  if (typeof window === "undefined") return "/__playground__/demo"
  return `${window.location.origin}/__playground__/demo`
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
  const [runs, setRuns] = useState("1")
  const [speedMs, setSpeedMs] = useState("250")
  const [baseUrl, setBaseUrl] = useState(defaultDemoBaseUrl)
  const [preferLocalRunner, setPreferLocalRunner] = useState(false)
  const [lastRunner, setLastRunner] = useState<{
    command: string
    simulationId: string
  } | null>(null)

  const effectiveScenarioId = scenarioId || scenarios[0]?.id || ""
  const selected = useMemo(
    () => scenarios.find((row) => row.id === effectiveScenarioId) ?? null,
    [scenarios, effectiveScenarioId]
  )

  const start = useMutation({
    mutationFn: () =>
      startPlaygroundSimulation(slug, siteId, {
        scenarioId: effectiveScenarioId,
        runs: Math.max(1, Number(runs) || 1),
        speedMs: Math.max(0, Number(speedMs) || 0),
        baseUrl: baseUrl.trim() || defaultDemoBaseUrl(),
        writeKey: readWriteKey(site?.id ?? siteId) ?? undefined,
        preferLocalRunner,
      }),
    onSuccess: async (result) => {
      toast.success(`Started ${result.simulation.scenarioName}`)
      if (result.simulation.runnerToken) {
        setLastRunner({
          simulationId: result.simulation.id,
          command: runnerCommand({
            apiOrigin: window.location.origin,
            siteId: result.simulation.siteId,
            simulationId: result.simulation.id,
            token: result.simulation.runnerToken,
            baseUrl: result.baseUrl,
          }),
        })
      } else {
        setLastRunner(null)
        if (
          result.simulation.mode === "human" ||
          result.simulation.mode === "browser_agent"
        ) {
          await navigate({
            to: "/$slug/$siteId/playground/$simulationId",
            params: {
              slug,
              siteId,
              simulationId: result.simulation.id,
            },
          })
        }
      }
      await queryClient.invalidateQueries({
        queryKey: ["playground-simulations", slug, siteId],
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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 pb-16">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Agent Playground
            </h1>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/$slug/$siteId" params={{ slug, siteId }}>
              Back to traffic
            </Link>
          </Button>
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Run controlled human, browser-agent, crawler, and server scenarios
          against {site?.domain ?? siteId}. Browser modes run on Cloudflare
          Browser Run with a realtime Live View. Simulated traffic stays out of
          production analytics unless you open it from here.
        </p>
      </div>

      <section className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <h2 className="text-sm font-medium">Start simulation</h2>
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
            {selected ? <ScenarioSummary scenario={selected} /> : null}
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel>Runs</FieldLabel>
                <Input
                  value={runs}
                  onChange={(event) => setRuns(event.target.value)}
                  inputMode="numeric"
                />
              </Field>
              <Field>
                <FieldLabel>Speed (ms)</FieldLabel>
                <Input
                  value={speedMs}
                  onChange={(event) => setSpeedMs(event.target.value)}
                  inputMode="numeric"
                />
              </Field>
            </div>
            <Field>
              <FieldLabel>Target website base URL</FieldLabel>
              <Input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder={defaultDemoBaseUrl()}
              />
              <p className="text-xs text-muted-foreground">
                Defaults to the embedded Lumenboard demo at{" "}
                <code>/__playground__/demo</code> on this origin (works with
                tunnels). Site domain must match this host (e.g.{" "}
                <code>localhost</code>).
              </p>
            </Field>
            {(selected?.mode === "human" ||
              selected?.mode === "browser_agent") && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={preferLocalRunner}
                  onChange={(event) =>
                    setPreferLocalRunner(event.target.checked)
                  }
                />
                Use local Playwright CLI instead of Browser Run
              </label>
            )}
          </FieldGroup>
          <Button
            type="button"
            disabled={
              !effectiveScenarioId || start.isPending || site?.revokedAt != null
            }
            onClick={() => start.mutate()}
          >
            {start.isPending ? "Starting…" : "Start"}
          </Button>
          {lastRunner ? (
            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <p className="text-sm font-medium">Local Playwright runner</p>
              <p className="text-xs text-muted-foreground">
                Paste this in another terminal after{" "}
                <code>bun run --cwd apps/playground install:browsers</code>.
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-muted/50 p-2 text-[11px] leading-relaxed">
                {lastRunner.command}
              </pre>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(lastRunner.command)
                  toast.success("Runner command copied")
                }}
              >
                Copy command
              </Button>
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-medium">Recent simulations</h2>
          {simulations.length === 0 ? (
            <p className="text-sm text-muted-foreground">No simulations yet.</p>
          ) : (
            <ul className="space-y-3">
              {simulations.map((row) => (
                <li
                  key={row.id}
                  className="space-y-2 rounded-lg border border-border/70 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {row.scenarioName}
                      </p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {row.id}
                      </p>
                    </div>
                    <Badge variant={statusTone(row.status)}>{row.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {row.mode} · action: {row.currentAction || "—"} · events:{" "}
                    {row.eventsGenerated}
                  </p>
                  {row.pagesVisited.length > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      pages: {row.pagesVisited.join(", ")}
                    </p>
                  ) : null}
                  {row.errors.length > 0 ? (
                    <p className="text-xs text-destructive">
                      {row.errors.slice(0, 3).join(" · ")}
                    </p>
                  ) : null}
                  {row.result?.checks ? (
                    <ul className="space-y-1 text-xs">
                      {row.result.checks.map((check) => (
                        <li key={check.name}>
                          {check.verdict} · {check.name}: expected{" "}
                          {check.expected}, got {check.actual}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {row.status === "queued" || row.status === "running" ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={stop.isPending}
                        onClick={() => stop.mutate(row.id)}
                      >
                        Stop
                      </Button>
                    ) : null}
                    <Button asChild size="xs" variant="ghost">
                      <Link
                        to="/$slug/$siteId/playground/$simulationId"
                        params={{ slug, siteId, simulationId: row.id }}
                      >
                        Open detail
                      </Link>
                    </Button>
                    <Button asChild size="xs" variant="ghost">
                      <Link
                        to="/$slug/$siteId/activity"
                        params={{ slug, siteId }}
                        search={(prev) => ({
                          ...prev,
                          simulation_id: row.id,
                          simulated: true,
                          bots: true,
                        })}
                      >
                        Inspect activity
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}

function ScenarioSummary({ scenario }: { scenario: PlaygroundScenario }) {
  return (
    <div className="rounded-lg border border-border/60 p-3 text-sm">
      <p className="font-medium">{scenario.name}</p>
      <p className="mt-1 text-muted-foreground">{scenario.description}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        mode {scenario.mode} · {scenario.actionCount} actions · start{" "}
        {scenario.initialPath}
      </p>
    </div>
  )
}
