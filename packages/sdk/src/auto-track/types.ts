import type { PropMap } from "../types"

export type AutoTrackFlags = {
  clicks: boolean
  outbound: boolean
  scroll: boolean
  forms: boolean
  downloads: boolean
  errors: boolean
  resources: boolean
  performance: boolean
}

export type AutoTrackOptions = Partial<AutoTrackFlags> & {
  downloadExtensions?: string[]
  scrollMilestones?: number[]
}

export type TrackFn = (name: string, props?: PropMap) => void

export const defaultDownloadExtensions = [
  "pdf",
  "csv",
  "xlsx",
  "xls",
  "docx",
  "doc",
  "zip",
  "gz",
  "txt",
]

export const defaultScrollMilestones = [25, 50, 75, 90, 100]

export function resolveAutoTrack(options?: AutoTrackOptions): AutoTrackFlags {
  return {
    clicks: options?.clicks === true,
    outbound: options?.outbound === true,
    scroll: options?.scroll === true,
    forms: options?.forms === true,
    downloads: options?.downloads === true,
    errors: options?.errors === true,
    resources: options?.resources === true,
    performance: options?.performance === true,
  }
}
