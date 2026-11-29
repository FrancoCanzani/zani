import { useMemo, useState, type ReactNode } from "react"
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Link, getRouteApi } from "@tanstack/react-router"
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon } from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"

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

import { formatMoney } from "@features/revenue/api"
import {
  changePercent,
  deleteSite,
  revokeSite,
  sitesQueryOptions,
  sitesSummaryQueryOptions,
  type Site,
  type SiteSummary,
} from "@features/sites/api"
import { workspaceQueryOptions } from "@features/workspaces/api"
import {
  canManageBusiness,
  parseWorkspaceRole,
} from "@features/workspaces/lib/role"

type SortKey = "name" | "visitors" | "mrr"
type SortDir = "asc" | "desc"

const routeApi = getRouteApi("/_authed/$slug/")

function Delta({ value, label }: { value: number; label: string }) {
  return (
    <span
      className={cn(
        "tabular-nums",
        value > 0 && "text-emerald-600",
        value < 0 && "text-red-600",
        value === 0 && "text-muted-foreground"
      )}
    >
      {label}
    </span>
  )
}

function visitorsDeltaLabel(change: number) {
  return `${change > 0 ? "+" : ""}${change}%`
}

function mrrDeltaLabel(change: number, currency: string) {
  const sign = change > 0 ? "+" : change < 0 ? "−" : ""
  return `${sign}${formatMoney(Math.abs(change), currency)}`
}

function MetricPair({
  total,
  variation,
  className,
}: {
  total: string
  variation: ReactNode | null
  className?: string
}) {
  return (
    <span
      className={cn(
        "flex w-28 items-baseline justify-end gap-1.5 sm:w-32",
        className
      )}
    >
      <span className="text-foreground tabular-nums">{total}</span>
      {variation}
    </span>
  )
}

function hasCount(total: number, previous: number) {
  return total !== 0 || previous !== 0
}

function changeLabel(change: number, label: string) {
  if (change === 0) return null
  return <Delta value={change} label={label} />
}

function SiteVisitors({ summary }: { summary: SiteSummary | undefined }) {
  if (!summary || !hasCount(summary.visitors, summary.previousVisitors)) {
    return null
  }
  const visitorsChange =
    changePercent(summary.visitors, summary.previousVisitors) ?? 0
  return (
    <MetricPair
      total={summary.visitors.toLocaleString()}
      variation={changeLabel(visitorsChange, visitorsDeltaLabel(visitorsChange))}
      className="ml-auto w-auto sm:w-auto"
    />
  )
}

function SiteMrr({ summary }: { summary: SiteSummary | undefined }) {
  if (!summary?.mrr || !hasCount(summary.mrr.value, summary.mrr.previous)) {
    return null
  }
  const mrrChange = summary.mrr.value - summary.mrr.previous
  return (
    <MetricPair
      total={formatMoney(summary.mrr.value, summary.mrr.currency)}
      variation={changeLabel(
        mrrChange,
        mrrDeltaLabel(mrrChange, summary.mrr.currency)
      )}
      className="ml-auto w-auto sm:w-auto"
    />
  )
}

function SortHeader({
  label,
  active,
  dir,
  onClick,
}: {
  label: string
  active: boolean
  dir: SortDir
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 rounded-sm hover:text-foreground"
      onClick={onClick}
    >
      {label}
      {active ? (
        dir === "asc" ? (
          <ArrowUpIcon className="size-3" />
        ) : (
          <ArrowDownIcon className="size-3" />
        )
      ) : null}
    </button>
  )
}

function TotalsRow({ summaries }: { summaries: SiteSummary[] }) {
  const visitors = summaries.reduce((sum, row) => sum + row.visitors, 0)
  const previousVisitors = summaries.reduce(
    (sum, row) => sum + row.previousVisitors,
    0
  )
  const visitorsChange = changePercent(visitors, previousVisitors) ?? 0
  const showVisitors = hasCount(visitors, previousVisitors)

  const mrrByCurrency = new Map<string, { value: number; previous: number }>()
  for (const row of summaries) {
    if (!row.mrr) continue
    const known = mrrByCurrency.get(row.mrr.currency) ?? {
      value: 0,
      previous: 0,
    }
    mrrByCurrency.set(row.mrr.currency, {
      value: known.value + row.mrr.value,
      previous: known.previous + row.mrr.previous,
    })
  }
  const mrr =
    [...mrrByCurrency.entries()].sort((a, b) => b[1].value - a[1].value)[0] ??
    null
  const mrrChange = mrr ? mrr[1].value - mrr[1].previous : 0
  const showMrr = mrr ? hasCount(mrr[1].value, mrr[1].previous) : false
  return (
    <tr className="border-t border-foreground/15">
      <td className="py-3 font-medium">Total</td>
      <td className="py-3 text-right font-mono text-xs text-muted-foreground">
        {showVisitors ? (
          <MetricPair
            total={visitors.toLocaleString()}
            variation={changeLabel(
              visitorsChange,
              visitorsDeltaLabel(visitorsChange)
            )}
            className="ml-auto w-auto sm:w-auto"
          />
        ) : null}
      </td>
      <td className="hidden py-3 text-right font-mono text-xs text-muted-foreground sm:table-cell">
        {showMrr && mrr ? (
          <MetricPair
            total={formatMoney(mrr[1].value, mrr[0])}
            variation={changeLabel(mrrChange, mrrDeltaLabel(mrrChange, mrr[0]))}
            className="ml-auto w-auto sm:w-auto"
          />
        ) : null}
      </td>
      <td />
    </tr>
  )
}

function SiteActions({
  site,
  onPause,
  onDelete,
}: {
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
          className="text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuItem onSelect={onPause}>Pause</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function metricValue(summary: SiteSummary | undefined, key: SortKey) {
  if (!summary) return 0
  if (key === "visitors") return summary.visitors
  if (key === "mrr") return summary.mrr?.value ?? 0
  return 0
}

export function SitesPage() {
  const { slug } = routeApi.useParams()
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(sitesQueryOptions(slug))
  const { data: summaryRows } = useSuspenseQuery(sitesSummaryQueryOptions(slug))
  const { data: workspaceData } = useSuspenseQuery(workspaceQueryOptions(slug))
  const role = parseWorkspaceRole(workspaceData.workspace.role)
  const canManage = role ? canManageBusiness(role) : false
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: "name",
    dir: "asc",
  })
  const [pending, setPending] = useState<Site | null>(null)
  const [mode, setMode] = useState<"pause" | "delete">("pause")
  const [deleteConfirm, setDeleteConfirm] = useState("")
  const summaries = useMemo(
    () => new Map(summaryRows.map((row) => [row.siteId, row])),
    [summaryRows]
  )

  const sortedSites = useMemo(() => {
    const copy = data.sites.filter((site) => site.revokedAt === null)
    copy.sort((a, b) => {
      const dir = sort.dir === "asc" ? 1 : -1
      if (sort.key === "name") {
        return (
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) * dir
        )
      }
      return (
        (metricValue(summaries.get(a.id), sort.key) -
          metricValue(summaries.get(b.id), sort.key)) *
        dir
      )
    })
    return copy
  }, [data.sites, sort, summaries])

  const activeSummaries = useMemo(
    () =>
      sortedSites.flatMap((site) => {
        const summary = summaries.get(site.id)
        return summary ? [summary] : []
      }),
    [sortedSites, summaries]
  )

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

  function toggleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" }
    )
  }

  const busy = pause.isPending || remove.isPending
  const deleteReady =
    pending !== null &&
    deleteConfirm.trim().toLowerCase() === pending.domain.trim().toLowerCase()

  return (
    <div className="flex flex-1 flex-col">
      {sortedSites.length === 0 ? (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyTitle>No sites yet</EmptyTitle>
            <EmptyDescription>
              Add a domain to record its pageviews.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to="/$slug/new" params={{ slug }}>
                Add a site
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="flex flex-1 flex-col gap-8">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-4xl font-light tracking-tight">Sites</h1>
            <Button asChild className="shrink-0">
              <Link to="/$slug/new" params={{ slug }}>
                Add a site
              </Link>
            </Button>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-dashed border-foreground/25 text-muted-foreground">
                <th className="py-2.5 text-left font-normal">
                  <SortHeader
                    label="Name"
                    active={sort.key === "name"}
                    dir={sort.dir}
                    onClick={() => toggleSort("name")}
                  />
                </th>
                <th className="py-2.5 text-right font-normal">
                  <SortHeader
                    label="Visitors"
                    active={sort.key === "visitors"}
                    dir={sort.dir}
                    onClick={() => toggleSort("visitors")}
                  />
                </th>
                <th className="hidden py-2.5 text-right font-normal sm:table-cell">
                  <SortHeader
                    label="MRR"
                    active={sort.key === "mrr"}
                    dir={sort.dir}
                    onClick={() => toggleSort("mrr")}
                  />
                </th>
                <th className="py-2.5 text-right font-normal">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedSites.map((site) => {
                const summary = summaries.get(site.id)
                return (
                  <tr
                    key={site.id}
                    className="border-b border-border/60 transition-colors last:border-b-0 hover:bg-muted/50"
                  >
                    <td className="py-3 pr-3">
                      <Link
                        to="/$slug/$siteId"
                        params={{ slug, siteId: site.domain }}
                        className="flex min-w-0 items-baseline gap-3"
                      >
                        <span className="truncate">{site.name}</span>
                        <span className="hidden truncate font-mono text-xs text-muted-foreground sm:inline">
                          {site.domain}
                        </span>
                      </Link>
                    </td>
                    <td className="py-3 text-right font-mono text-xs text-muted-foreground">
                      <SiteVisitors summary={summary} />
                    </td>
                    <td className="hidden py-3 text-right font-mono text-xs text-muted-foreground sm:table-cell">
                      <SiteMrr summary={summary} />
                    </td>
                    <td className="py-2 text-right">
                      {canManage ? (
                        <SiteActions
                          site={site}
                          onPause={() => openAction(site, "pause")}
                          onDelete={() => openAction(site, "delete")}
                        />
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            {sortedSites.length > 1 ? (
              <tfoot>
                <TotalsRow summaries={activeSummaries} />
              </tfoot>
            ) : null}
          </table>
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
                  Pageviews and revenue for this site are removed. Type{" "}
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
