import { createClient } from "./client"

declare global {
  interface Window {
    zani?: ReturnType<typeof createClient>
  }
}

;(() => {
  const el = document.currentScript
  if (!(el instanceof HTMLScriptElement)) return
  const key = el.getAttribute("data-key")
  if (!key) return
  const collectUrl = new URL("/api/v1/collect", el.src)
  const identifyUrl = new URL("/api/v1/identify", el.src)
  window.zani = createClient({
    writeKey: key,
    collectUrl,
    identifyUrl,
    autoPageviews: true,
  })
})()
