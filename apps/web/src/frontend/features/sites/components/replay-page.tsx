import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query"
import { getRouteApi, Link } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"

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
import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"

import {
  deleteRecording,
  recordingDetailQueryOptions,
  recordingsQueryOptions,
  type SessionRecording,
} from "../api"
import {
  recordingStatusHint,
  recordingStatusLabel,
} from "../lib/recording-status"
import { PageHeader } from "./page-header"
import { ReplayPlayer } from "./replay-player"

const routeApi = getRouteApi("/_authed/$slug/$siteId/_dashboard/replay")

function formatWhen(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(ms)
}

function formatDuration(ms: number) {
  if (ms < 1000) return "<1s"
  const total = Math.round(ms / 1000)
  if (total < 60) return `${total}s`
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}m ${seconds}s`
}

function actorLabel(row: SessionRecording) {
  const agent =
    row.sessionKind === "browser_agent" || row.actorType === "agent"
  const base = agent
    ? `Browser agent${row.actorProvider ? ` · ${row.actorProvider}` : ""}`
    : "Human"
  if (row.simulationId) return `Simulated · ${base}`
  return base
}

export function ReplayPage() {
  const { slug, siteId } = routeApi.useParams()
  const search = routeApi.useSearch()
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState<string | undefined>(
    search.recordingId
  )
  const activeItemRef = useRef<HTMLButtonElement>(null)

  const list = useInfiniteQuery(
    recordingsQueryOptions(slug, siteId, {
      sessionId: search.sessionId,
      journeyId: search.journeyId,
      simulationId: search.simulationId,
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

  useEffect(() => {
    if (!activeId) return
    activeItemRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    })
  }, [activeId, recordings.length])

  return (
    <div className="grid gap-6 pb-24 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:items-start">
      <section className="lg:sticky lg:top-4 lg:self-start">
        <div className="overflow-hidden rounded-xl border border-border/70 bg-background">
          <div className="space-y-2 border-b border-border/60 px-3 py-3">
            <PageHeader
              title="Replay"
              description="Session history for humans and browser agents."
            />
            {(search.journeyId || search.simulationId || search.actorType) && (
              <p className="rounded-lg border border-border/70 px-2.5 py-1.5 text-[12px] text-muted-foreground">
                Filtered
                {search.actorType ? ` · ${search.actorType}` : ""}
                {search.journeyId
                  ? ` · journey ${search.journeyId.slice(0, 8)}`
                  : ""}
                {search.simulationId
                  ? ` · simulation ${search.simulationId.slice(0, 8)}`
                  : ""}
              </p>
            )}
          </div>
          <div className="max-h-[min(72vh,720px)] space-y-1 overflow-y-auto p-2">
            {recordings.map((row) => {
              const active = row.id === activeId
              const agent =
                row.sessionKind === "browser_agent" || row.actorType === "agent"
              return (
                <button
                  key={row.id}
                  ref={active ? activeItemRef : undefined}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full rounded-lg px-3 py-2.5 text-left transition ${
                    active
                      ? "bg-foreground text-background"
                      : "hover:bg-foreground/[0.04]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {actorLabel(row)}
                      </p>
                      <p
                        className={`text-[12px] ${
                          active
                            ? "text-background/70"
                            : "text-muted-foreground"
                        }`}
                      >
                        {formatWhen(row.startedAt)} ·{" "}
                        {formatDuration(row.durationMs)}
                      </p>
                    </div>
                    <Badge
                      variant={active ? "secondary" : "outline"}
                      title={recordingStatusHint(row.status)}
                      className="shrink-0"
                    >
                      {recordingStatusLabel(row.status)}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className={`inline-flex h-1.5 w-1.5 rounded-full ${
                        agent
                          ? active
                            ? "bg-background"
                            : "bg-foreground/70"
                          : active
                            ? "bg-background/60"
                            : "bg-muted-foreground/50"
                      }`}
                    />
                    <p
                      className={`truncate font-mono text-[11px] ${
                        active
                          ? "text-background/70"
                          : "text-muted-foreground"
                      }`}
                    >
                      {row.entryPath || "/"}
                    </p>
                  </div>
                </button>
              )
            })}
            {recordings.length === 0 && !list.isLoading ? (
              <p className="rounded-lg border border-dashed border-border/70 px-3 py-6 text-sm text-muted-foreground">
                No recordings yet. Enable replay on the site SDK to capture
                browser sessions.
              </p>
            ) : null}
            {list.isLoading ? (
              <p className="px-2 py-4 text-sm text-muted-foreground">
                Loading recordings…
              </p>
            ) : null}
            {list.hasNextPage ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                Load more
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="min-w-0 space-y-4">
        {detail.data ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">
                  {actorLabel(detail.data.recording)}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {formatWhen(detail.data.recording.startedAt)} ·{" "}
                  {recordingStatusLabel(detail.data.recording.status)}
                  {recordingStatusHint(detail.data.recording.status)
                    ? ` · ${recordingStatusHint(detail.data.recording.status)}`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {detail.data.recording.simulationId ? (
                  <Button asChild size="sm" variant="outline">
                    <Link
                      to="/$slug/$siteId/playground/$simulationId"
                      params={{
                        slug,
                        siteId,
                        simulationId: detail.data.recording.simulationId,
                      }}
                    >
                      Open simulation
                    </Link>
                  </Button>
                ) : null}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" size="sm" variant="outline">
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete recording?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This removes the recording and its stored chunks. It
                        cannot be undone.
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
              </div>
            </div>
            <ReplayPlayer
              key={detail.data.recording.id}
              slug={slug}
              siteId={siteId}
              recording={detail.data.recording}
            />
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-border/70 px-4 py-16 text-center text-sm text-muted-foreground">
            {list.isLoading || detail.isLoading
              ? "Loading recording…"
              : "Select a recording to play."}
          </div>
        )}
      </section>
    </div>
  )
}
