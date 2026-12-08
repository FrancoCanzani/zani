import { useSuspenseQuery } from "@tanstack/react-query"

import { sitePropertiesQueryOptions } from "../api"
import { SettingsSection } from "./settings-section"

export function PropertySettings({
  slug,
  siteId,
}: {
  slug: string
  siteId: string
}) {
  const { data } = useSuspenseQuery(sitePropertiesQueryOptions(slug, siteId))

  return (
    <SettingsSection
      id="properties"
      title="Properties"
      description="Keys sent on events. Open one on Traffic to see its values."
    >
      {data.keys.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">No properties yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.keys.map((row) => (
            <li
              key={row.key}
              className="flex items-center justify-between gap-3 py-2.5 text-[13px] first:pt-0 last:pb-0"
            >
              <span className="truncate">{row.key}</span>
              <span className="shrink-0 text-muted-foreground">
                <span className="font-mono tabular-nums">
                  {row.visitors.toLocaleString()}
                </span>{" "}
                visitors
              </span>
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}
