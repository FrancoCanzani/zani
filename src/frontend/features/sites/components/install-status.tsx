import { useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2Icon } from "lucide-react"
import { useEffect } from "react"

import { formatRelative } from "@lib/utils"

import { siteSetupQueryOptions } from "../api"

const pollMs = 4_000

function StatusLabel({
  state,
  label,
}: {
  state: "done" | "waiting"
  label: string
}) {
  return (
    <span
      className={`ml-auto flex shrink-0 items-center gap-1.5 text-xs ${
        state === "done" ? "text-emerald-700" : "text-muted-foreground"
      }`}
    >
      {state === "done" ? (
        <CheckCircle2Icon aria-hidden className="size-3.5" />
      ) : (
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-500 opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
        </span>
      )}
      {label}
    </span>
  )
}

export function InstallStatus({
  slug,
  siteId,
  domain,
}: {
  slug: string
  siteId: string
  domain: string
}) {
  const queryClient = useQueryClient()
  const { data } = useQuery({
    ...siteSetupQueryOptions(slug, siteId),
    refetchInterval: (query) =>
      query.state.data?.setup.firstPageviewAt ? false : pollMs,
  })
  const setup = data?.setup
  const installed = Boolean(setup?.firstPageviewAt)

  useEffect(() => {
    if (!installed) return
    void queryClient.invalidateQueries({
      queryKey: ["site-stats", slug, siteId],
    })
  }, [installed, queryClient, slug, siteId])

  if (setup?.firstPageviewAt) {
    return (
      <div className="flex items-start gap-3 rounded-md border border-emerald-600/20 bg-emerald-500/5 px-3 py-2.5 text-sm">
        <div className="min-w-0 flex-1 leading-relaxed">
          <p className="text-foreground">Script installed</p>
          <p className="text-muted-foreground">
            First pageview {formatRelative(setup.firstPageviewAt)}
            {setup.firstPageviewPath ? (
              <>
                {" "}
                on{" "}
                <span className="font-mono text-xs">
                  {setup.firstPageviewPath}
                </span>
              </>
            ) : null}
            {setup.lastPageviewAt &&
            setup.lastPageviewAt !== setup.firstPageviewAt
              ? `, latest ${formatRelative(setup.lastPageviewAt)}`
              : ""}
            .
          </p>
        </div>
        <StatusLabel state="done" label="Receiving" />
      </div>
    )
  }

  return (
    <div className="flex items-start gap-3 rounded-md border border-dashed border-border px-3 py-2.5 text-sm">
      <div className="min-w-0 flex-1 leading-relaxed">
        <p className="text-foreground">No pageviews yet</p>
        <p className="text-muted-foreground">
          Paste the script on {domain} and load any page. This checks every few
          seconds.
        </p>
      </div>
      <StatusLabel state="waiting" label="Listening" />
    </div>
  )
}
