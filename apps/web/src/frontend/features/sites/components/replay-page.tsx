import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query"
import { getRouteApi } from "@tanstack/react-router"
import { useState } from "react"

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

import {
  deleteRecording,
  recordingDetailQueryOptions,
  recordingsQueryOptions,
  type SessionRecording,
} from "../api"
import { recordingStatusLabel } from "../lib/recording-status"
import { ReplayPlayer } from "./replay-player"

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
  const [selectedId, setSelectedId] = useState<string | undefined>(
    search.recordingId
  )

  const list = useInfiniteQuery(
    recordingsQueryOptions(slug, siteId, {
      sessionId: search.sessionId,
      journeyId: search.journeyId,
      actorType: search.actorType,
    })
  )

  const recordings =
    list.data?.pages.flatMap((page) => page.recordings) ?? []
  const activeId = selectedId || recordings[0]?.id
  const detail = useQuery({
    ...recordingDetailQueryOptions(slug, siteId, activeId || ""),
    enabled: Boolean(activeId),
  })

  if (recordings.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center pb-16 text-center text-sm text-muted-foreground">
        {list.isLoading ? "Loading…" : "No recordings yet"}
      </p>
    )
  }

  return (
    <div className="grid gap-3 pb-24 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:items-start">
      <section className="flex min-w-0 flex-col rounded-xl border border-border/70 bg-card p-4 lg:sticky lg:top-4 lg:self-start">
        <h2 className="text-[15px] font-medium tracking-tight">Sessions</h2>
        {(search.journeyId || search.actorType) && (
          <p className="mt-1 text-xs text-muted-foreground">
            {search.actorType ? search.actorType : "Filtered"}
            {search.journeyId ? ` · ${search.journeyId.slice(0, 8)}` : ""}
          </p>
        )}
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
          }
        />
      ) : (
        <p className="py-16 text-center text-sm text-muted-foreground">
          {detail.isLoading ? "Loading…" : "No recording selected"}
        </p>
      )}
    </div>
  )
}
