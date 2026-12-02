const source = `(() => {
  const el = document.currentScript
  if (!(el instanceof HTMLScriptElement)) return
  const key = el.getAttribute("data-key")
  if (!key) return
  const endpoint = new URL("/api/v1/collect", el.src)
  const namePattern = /^[a-z0-9_-]{1,32}$/
  const propKeyPattern = /^[a-z0-9_]{1,64}$/
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  const maxPropKeys = 8
  const maxPropValueLength = 255
  const aidKey = "zani_aid"
  let path = ""
  let utms = {
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    utmContent: "",
    utmTerm: "",
  }
  const readUtm = (name) => {
    const value = new URLSearchParams(location.search).get(name)
    if (!value) return ""
    const trimmed = value.trim()
    if (!trimmed || trimmed.length > 80) return ""
    return trimmed
  }
  const captureUtms = () => {
    const next = {
      utmSource: readUtm("utm_source"),
      utmMedium: readUtm("utm_medium"),
      utmCampaign: readUtm("utm_campaign"),
      utmContent: readUtm("utm_content"),
      utmTerm: readUtm("utm_term"),
    }
    if (Object.values(next).some(Boolean)) utms = next
  }
  const pagePath = () => {
    const hash = location.hash
    if (hash.startsWith("#/") || hash.startsWith("#!/")) {
      const query = hash.indexOf("?")
      return location.pathname + (query < 0 ? hash : hash.slice(0, query))
    }
    return location.pathname
  }
  const screenSize = () => {
    const width = window.screen?.width
    const height = window.screen?.height
    if (!width || !height) return
    return Math.round(width) + "x" + Math.round(height)
  }
  const newId = () => {
    try {
      if (crypto.randomUUID) return crypto.randomUUID()
    } catch (_) {}
    const bytes = new Uint8Array(16)
    try {
      crypto.getRandomValues(bytes)
    } catch (_) {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = (Math.random() * 256) | 0
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
    return (
      hex.slice(0, 8) +
      "-" +
      hex.slice(8, 12) +
      "-" +
      hex.slice(12, 16) +
      "-" +
      hex.slice(16, 20) +
      "-" +
      hex.slice(20)
    )
  }
  const anonymousId = (() => {
    try {
      const existing = localStorage.getItem(aidKey)
      if (existing && uuidPattern.test(existing)) return existing
      const id = newId()
      localStorage.setItem(aidKey, id)
      return id
    } catch (_) {
      return undefined
    }
  })()
  const normalizeProps = (input) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) return
    const props = {}
    let count = 0
    for (const [rawKey, rawValue] of Object.entries(input)) {
      if (count >= maxPropKeys) break
      const keyName = String(rawKey).trim().toLowerCase()
      if (!propKeyPattern.test(keyName)) continue
      if (rawValue === null) {
        props[keyName] = null
        count += 1
        continue
      }
      const type = typeof rawValue
      if (type === "boolean") {
        props[keyName] = rawValue
        count += 1
        continue
      }
      if (type === "number") {
        if (!Number.isFinite(rawValue)) continue
        props[keyName] = rawValue
        count += 1
        continue
      }
      if (type !== "string") continue
      const value = rawValue.trim().slice(0, maxPropValueLength)
      let ok = true
      for (let i = 0; i < value.length; i += 1) {
        if (value.charCodeAt(i) < 32) {
          ok = false
          break
        }
      }
      if (!ok) continue
      props[keyName] = value
      count += 1
    }
    return count > 0 ? props : undefined
  }
  let warnedOrigin = false
  const post = (body) => {
    fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "x-write-key": key },
      body: JSON.stringify(body),
      keepalive: true,
    })
      .then((response) => {
        if (response.status !== 403 || warnedOrigin) return
        warnedOrigin = true
        return response.json().then((result) => {
          console.warn(
            "zani: ignored a pageview from " + location.hostname +
              ". This write key only records " + (result.domain || "its own domain") + "."
          )
        })
      })
      .catch(() => {})
  }
  const send = (name, referrer, props) => {
    captureUtms()
    const body = {
      name,
      path: path || pagePath(),
      referrer,
      screen: screenSize(),
      utmSource: utms.utmSource || undefined,
      utmMedium: utms.utmMedium || undefined,
      utmCampaign: utms.utmCampaign || undefined,
      utmContent: utms.utmContent || undefined,
      utmTerm: utms.utmTerm || undefined,
    }
    if (anonymousId) body.anonymousId = anonymousId
    if (props) body.props = props
    post(body)
  }
  const trackPage = () => {
    const next = pagePath()
    if (next === path) return
    const referrer = path ? location.origin + path : document.referrer
    path = next
    send("pageview", referrer)
  }
  const track = (name, props) => {
    if (typeof name !== "string") return
    const trimmed = name.trim().toLowerCase()
    if (!namePattern.test(trimmed) || trimmed === "pageview") return
    if (!path) path = pagePath()
    send(trimmed, document.referrer, normalizeProps(props))
  }
  const push = history.pushState
  const replace = history.replaceState
  history.pushState = function () {
    const result = push.apply(this, arguments)
    trackPage()
    return result
  }
  history.replaceState = function () {
    const result = replace.apply(this, arguments)
    trackPage()
    return result
  }
  addEventListener("popstate", trackPage)
  addEventListener("hashchange", trackPage)
  captureUtms()
  trackPage()
  window.zani = { track }
})()
`

export function scriptResponse() {
  return new Response(source, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  })
}
