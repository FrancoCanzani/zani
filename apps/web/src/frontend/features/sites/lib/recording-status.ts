export function recordingStatusLabel(status: string) {
  switch (status) {
    case "completed":
      return "Complete"
    case "incomplete":
      return "Incomplete"
    case "recording":
      return "In progress"
    default:
      return status
  }
}

export function recordingStatusHint(status: string) {
  switch (status) {
    case "completed":
      return "Finished cleanly and ready to play."
    case "incomplete":
      return "Capture ended early; available events still play."
    case "recording":
      return "Still receiving chunks or recently abandoned."
    default:
      return undefined
  }
}
