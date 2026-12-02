import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Link, getRouteApi } from "@tanstack/react-router"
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
import { Textarea } from "@components/ui/textarea"
import { workspaceQueryOptions } from "@features/workspaces/api"

import {
  matchSite,
  playgroundScenariosQueryOptions,
  playgroundSimulationsQueryOptions,
  sitesQueryOptions,
  startPlaygroundSimulation,
  stopPlaygroundSimulation,
  type PlaygroundAction,
  type PlaygroundScenario,
  type PlaygroundSimulation,
} from "../api"

const routeApi = getRouteApi("/_authed/$slug/$siteId/playground")

const directionsPlaceholder = `go /
go /pricing
click [data-testid=plan-growth]
wait 400
go /docs
click text Getting started`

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
  siteId: string
  simulationId: string
  token: string
  baseUrl: string
  headed: boolean
}) {
  const headed = input.headed ? " --headed" : ""
  return `bun run --cwd apps/playground start -- --api=http://localhost:5173 --site=${input.siteId} --simulation=${input.simulationId} --token=${input.token} --base-url=${input.baseUrl} --collect-rewrite=http://localhost:5173/api/v1/collect${headed}`
}

function actionLabel(action: PlaygroundAction, index: number) {
  const note = action.note ? ` — ${action.note}` : ""
  switch (action.type) {
    case "goto":
      return `${index + 1}. Go to ${action.path ?? "/"}${note}`
    case "click":
      return `${index + 1}. Click ${action.selector ?? ""}${note}`
    case "click_text":
      return `${index + 1}. Click text “${action.text ?? ""}”${note}`
    case "fill":
      return `${index + 1}. Fill ${action.selector ?? ""}${note}`
    case "wait":
      return `${index + 1}. Wait ${action.ms ?? 0}ms${note}`
    case "track":
      return `${index + 1}. Track ${action.name ?? ""}${note}`
    default:
      return `${index + 1}. ${action.type}${note}`
  }
}

export function PlaygroundPage() {
  const { slug, siteId } = routeApi.useParams()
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
  const [launchMode, setLaunchMode] = useState<"preset" | "directions">(
    "directions"
  )
  const [scenarioId, setScenarioId] = useState("")
  const [directions, setDirections] = useState(directionsPlaceholder)
  const [agentMode, setAgentMode] = useState<"browser_agent" | "human">(
    "browser_agent"
  )
  const [runs, setRuns] = useState("1")
  const [speedMs, setSpeedMs] = useState("250")
  const [headed, setHeaded] = useState(true)
  const demoDefaultBaseUrl =
    site?.domain === "localhost" ? "http://localhost:5180" : ""
  const [baseUrl, setBaseUrl] = useState(demoDefaultBaseUrl)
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
    mutationFn: () => {
      const shared = {
        runs: Math.max(1, Number(runs) || 1),
        speedMs: Math.max(0, Number(speedMs) || 0),
        baseUrl:
          baseUrl.trim() ||
          (site?.domain === "localhost" ? "http://localhost:5180" : undefined),
      }
      if (launchMode === "directions") {
        return startPlaygroundSimulation(slug, siteId, {
          ...shared,
          directions,
          mode: agentMode,
        })
      }
      return startPlaygroundSimulation(slug, siteId, {
        ...shared,
        scenarioId: effectiveScenarioId,
      })
    },
    onSuccess: async (result) => {
      toast.success(`Started ${result.simulation.scenarioName}`)
      if (result.simulation.runnerToken) {
        setLastRunner({
          simulationId: result.simulation.id,
          command: runnerCommand({
            siteId: result.simulation.siteId,
            simulationId: result.simulation.id,
            token: result.simulation.runnerToken,
            baseUrl: result.baseUrl,
            headed,
          }),
        })
      } else {
        setLastRunner(null)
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
          Launch a browser agent with directions, watch the step list and
          current action, then open Activity / Actors / Replay for that
          simulation. Simulated traffic stays out of production analytics unless
          you open it from here.
        </p>
      </div>

      <section className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <h2 className="text-sm font-medium">Launch</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="xs"
              variant={launchMode === "directions" ? "secondary" : "outline"}
              onClick={() => setLaunchMode("directions")}
            >
              Directions
            </Button>
            <Button
              type="button"
              size="xs"
              variant={launchMode === "preset" ? "secondary" : "outline"}
              onClick={() => setLaunchMode("preset")}
            >
              Preset scenario
            </Button>
          </div>
          <FieldGroup>
            {launchMode === "directions" ? (
              <>
                <Field>
                  <FieldLabel>Directions</FieldLabel>
                  <Textarea
                    value={directions}
                    onChange={(event) => setDirections(event.target.value)}
                    rows={8}
                    className="font-mono text-xs"
                  />
                  <p className="text-xs text-muted-foreground">
                    One step per line:{" "}
                    <code>go /path</code>, <code>click selector</code>,{" "}
                    <code>click text Label</code>,{" "}
                    <code>fill selector value</code>, <code>wait 500</code>,{" "}
                    <code>track event_name</code>.
                  </p>
                </Field>
                <Field>
                  <FieldLabel>Run as</FieldLabel>
                  <Select
                    value={agentMode}
                    onValueChange={(value) =>
                      setAgentMode(value as "browser_agent" | "human")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="browser_agent">
                        Browser agent
                      </SelectItem>
                      <SelectItem value="human">Human</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </>
            ) : (
              <>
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
              </>
            )}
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
                placeholder={
                  site?.domain === "localhost"
                    ? "http://localhost:5180"
                    : site
                      ? `https://${site.domain}`
                      : "http://localhost:5180"
                }
              />
              <p className="text-xs text-muted-foreground">
                Demo site: <code>http://localhost:5180</code> with domain{" "}
                <code>localhost</code>.
              </p>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={headed}
                onChange={(event) => setHeaded(event.target.checked)}
                className="size-3.5 accent-foreground"
              />
              Watch browser window (<code>--headed</code>)
            </label>
          </FieldGroup>
          <Button
            type="button"
            disabled={
              (launchMode === "preset" && !effectiveScenarioId) ||
              (launchMode === "directions" && !directions.trim()) ||
              start.isPending ||
              site?.revokedAt != null
            }
            onClick={() => start.mutate()}
          >
            {start.isPending ? "Starting…" : "Launch"}
          </Button>
          {lastRunner ? (
            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <p className="text-sm font-medium">1. Run this locally</p>
              <p className="text-xs text-muted-foreground">
                Browser runs need the Playwright runner. Paste into another
                terminal (after{" "}
                <code>bun run --cwd apps/playground install:browsers</code>).
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-muted/50 p-2 text-[11px] leading-relaxed">
                {lastRunner.command}
              </pre>
              <div className="flex flex-wrap gap-2">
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
                <Button asChild size="xs" variant="ghost">
                  <Link
                    to="/$slug/$siteId/playground/$simulationId"
                    params={{
                      slug,
                      siteId,
                      simulationId: lastRunner.simulationId,
                    }}
                  >
                    2. Watch results
                  </Link>
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-medium">Recent runs</h2>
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
                    {row.mode} · now: {row.currentAction || "—"} · events:{" "}
                    {row.eventsGenerated}
                  </p>
                  {(row.actions?.length ?? 0) > 0 ? (
                    <ol className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
                      {row.actions!.slice(0, 8).map((action, index) => (
                        <li key={`${row.id}:${index}`}>
                          {actionLabel(action, index)}
                        </li>
                      ))}
                      {row.actions!.length > 8 ? (
                        <li>+{row.actions!.length - 8} more steps</li>
                      ) : null}
                    </ol>
                  ) : null}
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
                        Results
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
                          actor: "all",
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
                          simulation_id: row.id,
                          simulated: true,
                        })}
                      >
                        Replay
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
      {scenario.actions && scenario.actions.length > 0 ? (
        <ol className="mt-2 max-h-36 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
          {scenario.actions.map((action, index) => (
            <li key={`${scenario.id}:${index}`}>
              {actionLabel(action, index)}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}
