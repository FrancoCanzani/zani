import { expect, test } from "bun:test"
import { runInNewContext } from "node:vm"
import type { CollectEventPayload } from "@zani-analytics/shared"
import type { ZaniPublicApi } from "./src/types"

const build = await Bun.build({
  entrypoints: [import.meta.dir + "/src/auto.ts"],
  target: "browser",
  format: "iife",
})
const script = await build.outputs[0]!.text()

function browser(blocked = false) {
  let now = 1_800_000_000_000
  const values = new Map<string, string>()
  const requests: CollectEventPayload[] = []
  const timers: Array<() => void> = []
  const storage = {
    getItem(key: string) {
      if (blocked) throw Error()
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      if (blocked) throw Error()
      values.set(key, value)
    },
  }
  class HTMLScriptElement {
    src = "https://metrics.test/script.js"
    getAttribute(key: string) {
      return key === "data-key" ? "key" : null
    }
  }
  function load(path: string, referrer = "", status = 204) {
    const location = new URL(path, "https://site.test")
    const window = {} as { zani: ZaniPublicApi }
    const change = (_: unknown, title: string, url: string) => {
      location.href = new URL(url, location).href
    }
    const history = { pushState: change, replaceState: change }
    runInNewContext(script, {
      HTMLScriptElement,
      URLSearchParams,
      URL,
      crypto,
      window,
      location,
      history,
      document: { currentScript: new HTMLScriptElement(), referrer },
      Date: { now: () => now },
      addEventListener() {},
      localStorage: storage,
      sessionStorage: storage,
      setTimeout: (callback: () => void) => timers.push(callback),
      fetch: async (_url: URL, init: RequestInit) => {
        requests.push(JSON.parse(String(init.body)))
        if (status === 0) throw Error()
        return { status }
      },
    })
    return { client: window.zani, history }
  }
  return {
    load,
    requests,
    timers,
    advance(ms: number) {
      now += ms
    },
  }
}

test("SPA and full-page navigation preserve attribution until 30 minutes idle", () => {
  const b = browser()
  const page = b.load(
    "/?utm_source=launch",
    "https://news.test/story?private=yes"
  )
  page.history.pushState(null, "", "/pricing")
  page.history.replaceState(null, "", "/pricing")
  expect(b.requests).toHaveLength(2)
  b.advance(1_799_999)
  const next = b.load("/buy", "https://site.test/pricing")
  expect(b.requests[2]).toMatchObject({
    sessionId: b.requests[0]!.sessionId,
    path: "/buy",
    firstPath: "/",
    utmSource: "launch",
    referrer: "https://news.test/story",
  })
  b.advance(1_800_000)
  next.client.track("signup")
  expect(b.requests[3]!.anonymousId).toBe(b.requests[0]!.anonymousId)
  expect(b.requests[3]!.sessionId).not.toBe(b.requests[0]!.sessionId)
  expect(b.requests[3]!.utmSource).toBeUndefined()
  expect(b.requests[3]!.firstUtmSource).toBe("launch")
})

test("blocked storage keeps page-local identity and rotates an idle session", () => {
  const b = browser(true)
  const { client } = b.load("/")
  client.track("signup")
  b.advance(1_800_000)
  client.track("purchase")
  const [a, before, after] = b.requests
  expect(a!.anonymousId).toBeTruthy()
  expect(a!.sessionId).toBeTruthy()
  expect(before!.sessionId).toBe(a!.sessionId)
  expect(after!.anonymousId).toBe(a!.anonymousId)
  expect(after!.sessionId).not.toBe(a!.sessionId)
})

test("network and server failures retry once with the same id, client errors stop", async () => {
  for (const status of [0, 503, 400]) {
    const b = browser()
    b.load("/", "", status)
    await Bun.sleep(0)
    expect(b.timers.length).toBe(status === 400 ? 0 : 1)
    if (status === 400) continue
    b.timers.shift()!()
    await Bun.sleep(0)
    expect(b.timers).toHaveLength(0)
    expect(b.requests[0]!.eventId).toBeTruthy()
    expect(b.requests[1]).toEqual(b.requests[0])
  }
})
