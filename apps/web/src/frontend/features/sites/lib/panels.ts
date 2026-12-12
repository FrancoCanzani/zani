import type { FilterKey, SiteSearch } from "./search"

export type Breakdown =
  | "source"
  | "path"
  | "referrer"
  | "referrer_path"
  | "country"
  | "city"
  | "browser"
  | "device"
  | "os"
  | "screen"
  | "event"
  | "prop_key"
  | "prop_value"
  | "utm_source"
  | "utm_medium"
  | "utm_campaign"
  | "utm_content"
  | "utm_term"
  | "entry"
  | "exit"
  | "actor_type"
  | "actor_provider"
  | "actor_purpose"
  | "http_status"
  | "ai_funnel"

export type BreakdownTab = {
  key: Breakdown | "map"
  label: string
  filterKey: FilterKey
  view?: "list" | "map" | "ai_funnel" | "donut"
}

export type BreakdownPanelConfig = {
  id: string
  title: string
  tabs: BreakdownTab[]
}

export const breakdownPanels: BreakdownPanelConfig[] = [
  {
    id: "sources",
    title: "Sources",
    tabs: [
      { key: "source", label: "Channel", filterKey: "source" },
      { key: "referrer", label: "Referrer", filterKey: "referrer" },
      { key: "utm_source", label: "UTM", filterKey: "utm_source" },
      { key: "utm_campaign", label: "Campaign", filterKey: "utm_campaign" },
    ],
  },
  {
    id: "pages",
    title: "Pages",
    tabs: [
      { key: "entry", label: "Entry", filterKey: "path" },
      { key: "path", label: "All", filterKey: "path" },
      { key: "exit", label: "Exit", filterKey: "path" },
    ],
  },
  {
    id: "countries",
    title: "Countries",
    tabs: [
      { key: "map", label: "Map", filterKey: "country", view: "map" },
      { key: "country", label: "List", filterKey: "country", view: "list" },
      { key: "city", label: "City", filterKey: "city", view: "list" },
    ],
  },
  {
    id: "devices",
    title: "Devices",
    tabs: [
      { key: "device", label: "Device", filterKey: "device" },
      { key: "browser", label: "Browser", filterKey: "browser" },
      { key: "os", label: "OS", filterKey: "os" },
      { key: "screen", label: "Screen", filterKey: "screen" },
    ],
  },
  {
    id: "events",
    title: "Events",
    tabs: [
      { key: "event", label: "Events", filterKey: "event" },
      { key: "prop_key", label: "Properties", filterKey: "prop" },
    ],
  },
]

export function breakdownKey(tab: BreakdownTab): Breakdown {
  return tab.key === "map" ? "country" : tab.key
}

export function panelTabsForSearch(
  panel: BreakdownPanelConfig,
  search: SiteSearch
): BreakdownTab[] {
  switch (panel.id) {
    case "sources":
      if (search.referrer !== undefined) {
        return [
          {
            key: "referrer_path",
            label: "Path",
            filterKey: "referrer_path",
          },
        ]
      }
      return panel.tabs
    case "events":
      if (search.prop !== undefined) {
        return [
          {
            key: "prop_value",
            label: "Value",
            filterKey: "prop_value",
          },
        ]
      }
      if (search.event !== undefined) {
        return [
          {
            key: "prop_key",
            label: "Property",
            filterKey: "prop",
          },
        ]
      }
      return panel.tabs
    default:
      return panel.tabs
  }
}

export const defaultPanelBreakdowns: Breakdown[] = breakdownPanels.map(
  (panel) => breakdownKey(panel.tabs[0]!)
)

export const aiPanels: BreakdownPanelConfig[] = [
  {
    id: "actors",
    title: "Actors",
    tabs: [
      { key: "actor_type", label: "Type", filterKey: "actor", view: "donut" },
      { key: "actor_provider", label: "Provider", filterKey: "actor_provider" },
      { key: "actor_purpose", label: "Purpose", filterKey: "actor_purpose" },
      { key: "http_status", label: "Status", filterKey: "http_status" },
    ],
  },
  {
    id: "ai-pages",
    title: "AI traffic by page",
    tabs: [
      {
        key: "ai_funnel",
        label: "AI funnel",
        filterKey: "path",
        view: "ai_funnel",
      },
    ],
  },
]
