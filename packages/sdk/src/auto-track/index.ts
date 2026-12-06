import { installAttentionTracking } from "./attention"
import { installClickTracking } from "./clicks"
import { installErrorTracking } from "./errors"
import { installFormTracking } from "./forms"
import { installPerformanceTracking } from "./performance"
import { installScrollTracking } from "./scroll"
import {
  defaultDownloadExtensions,
  defaultScrollMilestones,
  resolveAutoTrack,
  type AutoTrackOptions,
  type TrackFn,
} from "./types"

export type { AutoTrackFlags, AutoTrackOptions } from "./types"
export { resolveAutoTrack } from "./types"

export function installAutoTracking(
  track: TrackFn,
  options?: AutoTrackOptions
) {
  const flags = resolveAutoTrack(options)
  const stoppers: Array<() => void> = []

  stoppers.push(
    installClickTracking(track, {
      clicks: flags.clicks,
      outbound: flags.outbound,
      downloads: flags.downloads,
      downloadExtensions:
        options?.downloadExtensions || defaultDownloadExtensions,
    })
  )

  if (flags.scroll) {
    stoppers.push(
      installScrollTracking(
        track,
        options?.scrollMilestones || defaultScrollMilestones
      )
    )
  }
  if (flags.forms) stoppers.push(installFormTracking(track))
  if (flags.errors || flags.resources) {
    stoppers.push(
      installErrorTracking(track, {
        errors: flags.errors,
        resources: flags.resources,
      })
    )
  }
  if (flags.performance) stoppers.push(installPerformanceTracking(track))
  if (flags.scroll || flags.clicks) {
    stoppers.push(installAttentionTracking(track))
  }

  return () => {
    for (const stop of stoppers) stop()
  }
}
