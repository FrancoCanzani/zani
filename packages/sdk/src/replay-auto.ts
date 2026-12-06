import { installRecording } from "./record"

declare global {
  interface Window {
    __zaniReplay?: typeof installRecording
  }
}

window.__zaniReplay = installRecording
