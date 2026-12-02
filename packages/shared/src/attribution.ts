export type TouchPoint = {
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  referrer?: string
  landing?: string
  at?: number
}

export type FirstTouchSnapshot = {
  path: string
  referrer: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
  utmContent: string
  utmTerm: string
  at: number
}

export type AttributionTouch = "first" | "last"

export type AttributionDimension =
  | "source"
  | "medium"
  | "campaign"
  | "landing"
