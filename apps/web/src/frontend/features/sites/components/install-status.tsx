import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

import { formatRelative } from "@lib/utils"

import { siteSetupQueryOptions } from "../api"
import { SettingsEmpty } from "./settings-section"

const pollMs = 4_000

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
  const { data, isError } = useQuery({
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

  if (!setup) {
    return (
      <SettingsEmpty>
        {isError ? "Could not check installation." : "Checking for pageviews…"}
      </SettingsEmpty>
    )
  }

  if (!setup.firstPageviewAt) {
    return (
      <SettingsEmpty>
        Visit {domain} after installing the script to record your first
        pageview.
      </SettingsEmpty>
    )
  }

  return (
    <p className="mt-3 text-sm text-muted-foreground [overflow-wrap:anywhere]">
      Last pageview{" "}
      {formatRelative(setup.lastPageviewAt ?? setup.firstPageviewAt)}
      {setup.firstPageviewPath && (
        <span className="block">
          First pageview on {setup.firstPageviewPath}
        </span>
      )}
    </p>
  )
}
