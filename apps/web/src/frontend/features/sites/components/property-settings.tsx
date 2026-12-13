import { useSuspenseQuery } from "@tanstack/react-query"

import { sitePropertiesQueryOptions } from "../api"
import { SettingsEmpty, SettingsSection } from "./settings-section"

export function PropertySettings({
  slug,
  siteId,
}: {
  slug: string
  siteId: string
}) {
  const { data } = useSuspenseQuery(sitePropertiesQueryOptions(slug, siteId))

  return (
    <SettingsSection id="properties" title="Properties">
      {data.keys.length === 0 ? (
        <SettingsEmpty>No properties yet.</SettingsEmpty>
      ) : (
        <ul className="mt-3 divide-y divide-border/50">
          {data.keys.map((row) => (
            <li
              key={row.key}
              className="flex items-center justify-between gap-3 py-2 text-base first:pt-0 last:pb-0"
            >
              <span className="truncate">{row.key}</span>
              <span className="shrink-0 text-muted-foreground">
                <span className="tabular-nums">
                  {row.visitors.toLocaleString()}
                </span>{" "}
                {row.visitors === 1 ? "visitor" : "visitors"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}
