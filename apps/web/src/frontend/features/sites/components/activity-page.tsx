import { useState } from "react"

import { ActivityFeed } from "./activity-feed"
import { useSiteSearch } from "../lib/use-site-search"

export function ActivityPage() {
  const { slug, siteId, range, filters, includeBots, toggleFilter } =
    useSiteSearch()
  const [now] = useState(Date.now)

  return (
    <div className="space-y-4">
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
