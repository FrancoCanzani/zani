import { Suspense, useId, useMemo, useState } from "react"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Link, getRouteApi } from "@tanstack/react-router"
import { EllipsisIcon } from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

import { Segmented } from "@components/segmented"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@components/ui/alert-dialog"
import { Button } from "@components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@components/ui/empty"
import { Input } from "@components/ui/input"
import { Skeleton } from "@components/ui/skeleton"

import {
  deleteSite,
  revokeSite,
  sitesQueryOptions,
  sitesSummaryQueryOptions,
  type Site,
  type SiteSummary,
  type SummaryRange,
} from "@features/sites/api"
import { changePercent } from "@features/sites/lib/metrics"
import { SitesPageSkeleton } from "@features/sites/components/skeletons"
import { workspaceQueryOptions } from "@features/workspaces/api"
import {
  canManageBusiness,
  parseWorkspaceRole,
} from "@features/workspaces/lib/role"

const routeApi = getRouteApi("/_authed/$slug/")

const summaryRanges = [
  "24h",
  "7d",
  "30d",
] as const satisfies readonly SummaryRange[]
const rangeLabels: Record<SummaryRange, string> = {
  "24h": "24h",
  "7d": "7d",
  "30d": "30d",
}

const sparklineAccent = "#7b9cd6"

function DeltaBadge({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "font-mono text-xs tabular-nums",
        value > 0 && "text-[#4f8b70] dark:text-[#7ec2a5]",
        value < 0 && "text-[#b86262] dark:text-[#d47a7a]",
        value === 0 && "text-muted-foreground"
      )}
    >
      {value > 0 ? "↑" : value < 0 ? "↓" : ""}
      {Math.abs(value)}%
    </span>
  )
}

function buildSparklinePaths(points: number[], width: number, height: number) {
  const padTop = 6
  const padBottom = 2
  const max = Math.max(...points, 0)
  if (points.length < 2 || max === 0) return null

  const usableHeight = height - padTop - padBottom
  const coords = points.map((value, index) => ({
    x: (index / (points.length - 1)) * width,
    y: padTop + (1 - value / max) * usableHeight,
  }))

  const n = coords.length
  const slopes = new Array<number>(n - 1)
  for (let i = 0; i < n - 1; i += 1) {
    slopes[i] =
      (coords[i + 1]!.y - coords[i]!.y) / (coords[i + 1]!.x - coords[i]!.x)
  }

  const tangents = new Array<number>(n)
  tangents[0] = slopes[0]!
  tangents[n - 1] = slopes[n - 2]!
  for (let i = 1; i < n - 1; i += 1) {
    const prev = slopes[i - 1]!
    const next = slopes[i]!
    if (prev * next <= 0) {
      tangents[i] = 0
    } else {
      const avg = (prev + next) / 2
      const limit = 3 * Math.min(Math.abs(prev), Math.abs(next))
      tangents[i] = Math.sign(avg) * Math.min(Math.abs(avg), limit)
    }
  }

  let line = `M ${coords[0]!.x.toFixed(2)} ${coords[0]!.y.toFixed(2)}`
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = coords[i]!
    const p1 = coords[i + 1]!
    const dx = (p1.x - p0.x) / 3
    const cx1 = p0.x + dx
    const cy1 = p0.y + tangents[i]! * dx
    const cx2 = p1.x - dx
    const cy2 = p1.y - tangents[i + 1]! * dx
    line += ` C ${cx1.toFixed(2)} ${cy1.toFixed(2)} ${cx2.toFixed(2)} ${cy2.toFixed(2)} ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
  }

  const area = `${line} L ${width} ${height} L 0 ${height} Z`
  return { line, area }
}

function Sparkline({ points }: { points: number[] }) {
  const gradientId = useId()
  const width = 240
  const height = 40
  const paths = useMemo(
    () => buildSparklinePaths(points, width, height),
    [points]
  )

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="block h-10 w-full"
    >
      {paths ? (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={sparklineAccent}
                stopOpacity={0.16}
              />
              <stop offset="100%" stopColor={sparklineAccent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={paths.area} fill={`url(#${gradientId})`} />
          <path
            d={paths.line}
            fill="none"
            stroke={sparklineAccent}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        </>
      ) : (
        <line
          x1={0}
          y1={height - 2}
          x2={width}
          y2={height - 2}
          stroke="var(--border)"
          strokeWidth={1}
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}

function SiteActions({
  slug,
  site,
  onPause,
  onDelete,
}: {
  slug: string
  site: Site
  onPause: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={`Actions for ${site.domain}`}
          className="text-muted-foreground transition-opacity hover:bg-accent hover:text-foreground can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:focus-visible:opacity-100 can-hover:data-[state=open]:opacity-100"
        >
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-36">
        <DropdownMenuItem asChild>
          <Link
            to="/$slug/$siteId/settings"
            params={{ slug, siteId: site.domain }}
          >
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onPause}>Pause</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SiteCard({
  slug,
  site,
  summary,
  loading,
  dimmed,
  canManage,
  onPause,
  onDelete,
}: {
  slug: string
  site: Site
  summary: SiteSummary | undefined
  loading: boolean
  dimmed: boolean
  canManage: boolean
  onPause: () => void
  onDelete: () => void
}) {
  const delta = summary
    ? changePercent(summary.visitors, summary.previousVisitors)
    : null

  return (
    <article className="group relative flex flex-col justify-between overflow-hidden rounded-xl bg-panel dark:border dark:border-border dark:shadow-card transition-colors hover:bg-muted has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
      <div className="flex items-start justify-between gap-3 p-3 pb-0">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-normal tracking-tight">
            <Link
              to="/$slug/$siteId"
              params={{ slug, siteId: site.domain }}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              {site.name}
            </Link>
          </h2>
          <p className="truncate text-xs text-muted-foreground">
            {site.domain}
          </p>
        </div>
        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          {summary && summary.online > 0 ? (
            <span
              className="inline-flex items-center gap-1.5 px-1 font-mono text-xs text-muted-foreground tabular-nums"
              title={`${summary.online.toLocaleString()} online now`}
            >
              <span aria-hidden className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#6ba88b] opacity-60" />
                <span className="relative inline-flex size-1.5 rounded-full bg-[#6ba88b]" />
              </span>
              {summary.online.toLocaleString()}
            </span>
          ) : null}
          {canManage ? (
            <SiteActions
              slug={slug}
              site={site}
              onPause={onPause}
              onDelete={onDelete}
            />
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-1 flex-col justify-end">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 pt-3 pb-1">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-3.5 w-16" />
          </div>
          <div className="h-10 w-full" />
        </div>
      ) : summary && !summary.hasEvents ? (
        <div className="flex min-h-20 flex-1 items-end px-3 pb-3">
          <p className="text-xs text-muted-foreground">
            Waiting for first pageview
          </p>
        </div>
      ) : (
        <div
          className={cn(
            "flex flex-1 flex-col justify-end transition-opacity",
            dimmed && "opacity-60"
          )}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 pt-3 pb-1">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-xl font-normal tracking-tight tabular-nums">
                {(summary?.visitors ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">visitors</span>
              {delta !== null && delta !== 0 ? (
                <DeltaBadge value={delta} />
              ) : null}
            </div>
            <span className="text-xs text-muted-foreground">
              <span className="font-mono tabular-nums">
                {(summary?.views ?? 0).toLocaleString()}
              </span>{" "}
              views
            </span>
          </div>
          <Sparkline points={summary?.points ?? []} />
        </div>
      )}
    </article>
  )
}

export function SitesPage() {
  return (
    <Suspense fallback={<SitesPageSkeleton />}>
      <SitesContent />
    </Suspense>
  )
}

function SitesContent() {
  const { slug } = routeApi.useParams()
  const queryClient = useQueryClient()
  const [range, setRange] = useState<SummaryRange>("7d")
  const { data } = useSuspenseQuery(sitesQueryOptions(slug))
  const summaryQuery = useQuery({
    ...sitesSummaryQueryOptions(slug, range),
    placeholderData: keepPreviousData,
  })
  const { data: workspaceData } = useSuspenseQuery(workspaceQueryOptions(slug))
  const role = parseWorkspaceRole(workspaceData.workspace.role)
  const canManage = role ? canManageBusiness(role) : false
  const [pending, setPending] = useState<Site | null>(null)
  const [mode, setMode] = useState<"pause" | "delete">("pause")
  const [deleteConfirm, setDeleteConfirm] = useState("")

  const summaries = useMemo(
    () => new Map((summaryQuery.data ?? []).map((row) => [row.siteId, row])),
    [summaryQuery.data]
  )

  const activeSites = useMemo(() => {
    const copy = data.sites.filter((site) => site.revokedAt === null)
    copy.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    )
    return copy
  }, [data.sites])

  const pause = useMutation({
    mutationFn: (site: Site) => revokeSite(slug, site.id),
    onSuccess: async () => {
      setPending(null)
      await queryClient.invalidateQueries({ queryKey: ["sites", slug] })
      await queryClient.invalidateQueries({ queryKey: ["sites-summary", slug] })
      toast.success("Site paused.")
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const remove = useMutation({
    mutationFn: (site: Site) => deleteSite(slug, site.id),
    onSuccess: async () => {
      setPending(null)
      setDeleteConfirm("")
      await queryClient.invalidateQueries({ queryKey: ["sites", slug] })
      await queryClient.invalidateQueries({ queryKey: ["sites-summary", slug] })
      toast.success("Site deleted.")
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  function openAction(site: Site, next: "pause" | "delete") {
    pause.reset()
    remove.reset()
    setDeleteConfirm("")
    setMode(next)
    setPending(site)
  }

  const busy = pause.isPending || remove.isPending
  const deleteReady =
    pending !== null &&
    deleteConfirm.trim().toLowerCase() === pending.domain.trim().toLowerCase()

  return (
    <div className="flex flex-1 flex-col">
      {activeSites.length === 0 ? (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyTitle>
              {data.sites.length ? "No active sites" : "No sites yet"}
            </EmptyTitle>
            <EmptyDescription>
              {canManage
                ? "Add a site and install the tracking script to see your traffic here."
                : "Ask a workspace owner or admin to add a site."}
            </EmptyDescription>
          </EmptyHeader>
          {canManage && (
            <EmptyContent>
              <Button asChild size="lg">
                <Link to="/$slug/new" params={{ slug }}>
                  Add a site
                </Link>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <div className="flex flex-1 flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-4xl font-light tracking-tight">Sites</h1>
            <div className="flex items-center gap-2">
              <Segmented
                label="Summary range"
                options={summaryRanges}
                value={range}
                labels={rangeLabels}
                onChange={setRange}
                onHover={(next) => {
                  void queryClient
                    .query(sitesSummaryQueryOptions(slug, next))
                    .catch(() => undefined)
                }}
              />
              {canManage && (
                <Button
                  asChild
                  size="sm"
                  className="h-[26px] shrink-0 rounded-[7px] px-2.5 text-sm"
                >
                  <Link to="/$slug/new" params={{ slug }}>
                    Add site
                  </Link>
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeSites.map((site) => (
              <SiteCard
                key={site.id}
                slug={slug}
                site={site}
                summary={summaries.get(site.id)}
                loading={summaryQuery.isPending && !summaryQuery.data}
                dimmed={summaryQuery.isPlaceholderData}
                canManage={canManage}
                onPause={() => openAction(site, "pause")}
                onDelete={() => openAction(site, "delete")}
              />
            ))}
          </div>
        </div>
      )}

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setPending(null)
            setDeleteConfirm("")
          }
        }}
      >
        <AlertDialogContent>
          {mode === "pause" ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Pause {pending?.domain}?</AlertDialogTitle>
                <AlertDialogDescription>
                  The script stops recording pageviews. Stats already collected
                  stay available.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy || pending === null}
                  onClick={() => {
                    if (pending) void pause.mutate(pending)
                  }}
                >
                  {pause.isPending ? "Pausing…" : "Pause"}
                </Button>
              </AlertDialogFooter>
            </>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {pending?.domain}?</AlertDialogTitle>
                <AlertDialogDescription>
                  All pageviews and events for this site are removed. Type{" "}
                  {pending?.domain} to confirm.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <Input
                value={deleteConfirm}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                disabled={busy}
                aria-label={`Type ${pending?.domain ?? ""} to delete`}
                placeholder={pending?.domain}
                onChange={(event) => setDeleteConfirm(event.target.value)}
              />
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy || !deleteReady}
                  onClick={() => {
                    if (pending) void remove.mutate(pending)
                  }}
                >
                  {remove.isPending ? "Deleting…" : "Delete"}
                </Button>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
