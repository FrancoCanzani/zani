import { Link } from "@tanstack/react-router"
import { useState } from "react"

import { Button } from "@components/ui/button"

import { ActivityFeed } from "./activity-feed"
import { useSiteSearch } from "../lib/use-site-search"

export function ActivityPage() {
  const { slug, siteId, range, filters, includeBots, search, toggleFilter } =
    useSiteSearch()
  const [now] = useState(Date.now)
  const simulationId = search.simulation_id

  return (
    <div className="space-y-4">
      {import.meta.env.DEV && simulationId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm">
          <p className="text-muted-foreground">
            Showing simulation{" "}
            <span className="font-mono text-[12px] text-foreground">
              {simulationId}
            </span>
          </p>
          <Button asChild size="xs" variant="outline">
            <Link
              to="/$slug/$siteId/playground/$simulationId"
              params={{ slug, siteId, simulationId }}
            >
              Open simulation detail
            </Link>
          </Button>
        </div>
      ) : null}
      <ActivityFeed
        slug={slug}
        siteId={siteId}
        range={range}
        filters={filters}
        includeBots={includeBots}
        live={false}
        framed={false}
        now={now}
        onSelect={toggleFilter}
      />
    </div>
  )
}
