import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { getRouteApi } from "@tanstack/react-router"
import { useEffect, useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@components/ui/alert-dialog"
import { Button } from "@components/ui/button"
import { workspaceQueryOptions } from "@features/workspaces/api"
import {
  canManageBusiness,
  parseWorkspaceRole,
} from "@features/workspaces/lib/role"

import {
  deleteRecording,
  recordingDetailQueryOptions,
  recordingEventsQueryOptions,
  recordingsQueryOptions,
  type SessionRecording,
} from "../api"
import { recordingStatusLabel } from "../lib/recording-status"
import { ReplayPlayer } from "./replay-player"
import { ReplayPageSkeleton, ReplayStageSkeleton } from "./skeletons"

const routeApi = getRouteApi("/_authed/$slug/$siteId/_dashboard/replay")

function formatWhen(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(ms)
}

function formatDuration(ms: number) {
  if (ms < 1000) return "<1s"
  const total = Math.round(ms / 1000)
  if (total < 60) return `${total}s`
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  if (seconds === 0) return `${minutes}m`
  return `${minutes}m ${seconds}s`
}

function sessionTitle(row: SessionRecording) {
  const agent =
    row.sessionKind === "browser_agent" || row.actorType === "agent"
  if (!agent) return row.entryPath || "/"
  const provider = row.actorProvider ? ` · ${row.actorProvider}` : ""
  return `Agent${provider}`
}

export function ReplayPage() {
  const { slug, siteId } = routeApi.useParams()
  const search = routeApi.useSearch()
  const queryClient = useQueryClient()
  const { data: workspaceData } = useSuspenseQuery(workspaceQueryOptions(slug))
  const role = parseWorkspaceRole(workspaceData.workspace.role)
  const canManage = role !== null && canManageBusiness(role)
  const [selectedId, setSelectedId] = useState<string | undefined>(
    search.recordingId
  )
  const actorType =
    search.actor === "all" ? undefined : (search.actor ?? "human")

  const list = useInfiniteQuery(
    recordingsQueryOptions(slug, siteId, {
      sessionId: search.sessionId,
      path: search.path,
      actorType,
    })
  )

  const recordings =
    list.data?.pages.flatMap((page) => page.recordings) ?? []
  const activeRecording =
    recordings.find((row) => row.id === selectedId) ?? recordings[0]
  const activeId = selectedId || recordings[0]?.id

  const detail = useQuery({
    ...recordingDetailQueryOptions(slug, siteId, activeId || ""),
    enabled: Boolean(activeId),
  })

  useEffect(() => {
    if (!activeId) return
    void queryClient
      .query(
        recordingEventsQueryOptions(
          slug,
          siteId,
          activeId,
          activeRecording?.status === "completed"
        )
      )
      .catch(() => undefined)
  }, [activeId, activeRecording?.status, queryClient, siteId, slug])

  function prefetchRecording(row: SessionRecording) {
    const swallow = () => undefined
    void queryClient
      .query(recordingDetailQueryOptions(slug, siteId, row.id))
      .catch(swallow)
    void queryClient
      .query(
        recordingEventsQueryOptions(
          slug,
          siteId,
          row.id,
          row.status === "completed"
        )
      )
      .catch(swallow)
  }

  if (list.isPending) {
    return <ReplayPageSkeleton />
  }

  if (recordings.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center pb-16 text-center text-sm text-muted-foreground">
        No recordings yet
      </p>
    )
  }

  return (
    <div className="grid gap-3 pb-24 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:items-start">
      <section className="flex min-w-0 flex-col rounded-xl border border-border/70 bg-card p-4 lg:sticky lg:top-4 lg:self-start">
        <h2 className="text-[15px] font-medium tracking-tight">Sessions</h2>
        {search.path ? (
          <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
            {search.path}
          </p>
        ) : null}
        <div className="mt-3 mb-1 flex h-6 items-center gap-3 border-b border-border/60 px-2 pb-1 text-xs text-muted-foreground">
          <span className="flex-1" />
          <span className="w-16 text-right">Length</span>
        </div>
        <ul className="max-h-[min(72vh,720px)] space-y-0.5 overflow-y-auto">
          {recordings.map((row) => {
            const active = row.id === activeId
            const status =
              row.status === "completed"
                ? ""
                : ` · ${recordingStatusLabel(row.status)}`
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onPointerEnter={() => prefetchRecording(row)}
                  onFocus={() => prefetchRecording(row)}
                  onClick={() => setSelectedId(row.id)}
                  className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${active ? "bg-muted/70" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono">
                      {sessionTitle(row)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatWhen(row.startedAt)}
                      {status}
                    </span>
                  </span>
                  <span className="w-16 shrink-0 text-right font-mono text-xs text-muted-foreground tabular-nums">
                    {formatDuration(row.durationMs)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {list.hasNextPage ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="mt-1 w-full text-muted-foreground"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Load more
          </Button>
        ) : null}
      </section>

      {detail.data ? (
        <ReplayPlayer
          key={detail.data.recording.id}
          slug={slug}
          siteId={siteId}
          recording={detail.data.recording}
          onDelete={
            canManage ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    className="text-muted-foreground"
                  >
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete recording?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This removes the recording and its stored chunks. It cannot
                      be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={async () => {
                        await deleteRecording(
                          slug,
                          siteId,
                          detail.data.recording.id
                        )
                        setSelectedId(undefined)
                        await queryClient.invalidateQueries({
                          queryKey: ["recordings", slug, siteId],
                        })
                      }}
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : undefined
          }
        />
      ) : detail.isPending ? (
        <ReplayStageSkeleton />
      ) : (
        <p className="py-16 text-center text-sm text-muted-foreground">
          No recording selected
        </p>
      )}
    </div>
  )
}
