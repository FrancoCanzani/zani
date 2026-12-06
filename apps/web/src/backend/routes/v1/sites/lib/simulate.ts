import type {
  analyticsSession,
  event,
  eventProp,
} from "../../../../db/schema"
import { newId } from "../../../../lib/utils"

const dayMs = 24 * 60 * 60 * 1000
const historyDays = 180
const launchDay = 128

export const simVisitorPrefix = "sim_vis_"

const referrerPaths: Record<string, string[]> = {
  "google.com": ["/search", "/url"],
  "news.ycombinator.com": ["/item", "/news", "/show"],
  "producthunt.com": ["/posts/zani", "/"],
  "reddit.com": ["/r/SaaS/comments", "/r/indiehackers/comments"],
  "t.co": ["/k3x9", "/p2m1"],
  "github.com": ["/franco/zani", "/trending"],
}

const signupProps = [
  { plan: "free", place: "hero" },
  { plan: "free", place: "pricing" },
  { plan: "pro", place: "pricing" },
  { plan: "free", place: "docs" },
]

type Channel = {
  weight: number
  signupRate: number
  referrer: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
  utmContent: string
  utmTerm: string
  landings: string[]
}

const blank = {
  utmSource: "",
  utmMedium: "",
  utmCampaign: "",
  utmContent: "",
  utmTerm: "",
}

const channels: Channel[] = [
  {
    weight: 30,
    signupRate: 0.035,
    referrer: "google.com",
    ...blank,
    landings: [
      "/blog/stripe-mrr-explained",
      "/blog/privacy-analytics",
      "/compare/plausible",
      "/docs",
      "/",
    ],
  },
  {
    weight: 20,
    signupRate: 0.05,
    referrer: "",
    ...blank,
    landings: ["/", "/", "/pricing", "/docs"],
  },
  {
    weight: 9,
    signupRate: 0.015,
    referrer: "reddit.com",
    ...blank,
    landings: ["/", "/blog/privacy-analytics"],
  },
  {
    weight: 5,
    signupRate: 0.025,
    referrer: "news.ycombinator.com",
    ...blank,
    landings: ["/", "/blog/stripe-mrr-explained"],
  },
  {
    weight: 3,
    signupRate: 0.02,
    referrer: "producthunt.com",
    ...blank,
    landings: ["/"],
  },
  {
    weight: 8,
    signupRate: 0.02,
    referrer: "t.co",
    ...blank,
    utmSource: "twitter",
    utmMedium: "social",
    utmCampaign: "launch",
    utmContent: "thread",
    landings: ["/", "/pricing"],
  },
  {
    weight: 5,
    signupRate: 0.07,
    referrer: "",
    ...blank,
    utmSource: "newsletter",
    utmMedium: "email",
    utmCampaign: "weekly",
    utmContent: "header",
    landings: ["/blog/stripe-mrr-explained", "/changelog"],
  },
  {
    weight: 6,
    signupRate: 0.06,
    referrer: "google.com",
    ...blank,
    utmSource: "google",
    utmMedium: "cpc",
    utmCampaign: "brand",
    utmContent: "ad1",
    utmTerm: "revenue analytics",
    landings: ["/pricing", "/"],
  },
  {
    weight: 4,
    signupRate: 0.045,
    referrer: "chatgpt.com",
    ...blank,
    landings: ["/", "/compare/plausible", "/docs"],
  },
  {
    weight: 2,
    signupRate: 0.05,
    referrer: "claude.ai",
    ...blank,
    landings: ["/", "/docs", "/compare/plausible"],
  },
  {
    weight: 2,
    signupRate: 0.04,
    referrer: "gemini.google.com",
    ...blank,
    landings: ["/", "/pricing", "/docs"],
  },
  {
    weight: 2,
    signupRate: 0.045,
    referrer: "www.perplexity.ai",
    ...blank,
    landings: ["/", "/blog/privacy-analytics", "/docs"],
  },
  {
    weight: 1,
    signupRate: 0.04,
    referrer: "copilot.microsoft.com",
    ...blank,
    landings: ["/", "/docs"],
  },
  {
    weight: 1,
    signupRate: 0.03,
    referrer: "meta.ai",
    ...blank,
    landings: ["/"],
  },
  {
    weight: 4,
    signupRate: 0.02,
    referrer: "github.com",
    ...blank,
    landings: ["/docs", "/docs/install"],
  },
  {
    weight: 3,
    signupRate: 0.01,
    referrer: "bing.com",
    ...blank,
    landings: ["/", "/blog/privacy-analytics"],
  },
  {
    weight: 2,
    signupRate: 0.03,
    referrer: "linkedin.com",
    ...blank,
    landings: ["/", "/about"],
  },
]

const launchChannels = [3, 4, 5]

const nextPages = [
  { path: "/pricing", weight: 30 },
  { path: "/docs", weight: 14 },
  { path: "/docs/install", weight: 8 },
  { path: "/", weight: 10 },
  { path: "/blog", weight: 8 },
  { path: "/changelog", weight: 6 },
  { path: "/about", weight: 5 },
  { path: "/compare/plausible", weight: 6 },
]

const countries = [
  {
    code: "US",
    weight: 34,
    cities: ["New York", "San Francisco", "Austin", "Seattle"],
  },
  { code: "GB", weight: 10, cities: ["London", "Manchester"] },
  { code: "DE", weight: 9, cities: ["Berlin", "Munich"] },
  { code: "IN", weight: 8, cities: ["Bengaluru", "Mumbai"] },
  { code: "FR", weight: 6, cities: ["Paris", "Lyon"] },
  { code: "CA", weight: 6, cities: ["Toronto", "Vancouver"] },
  { code: "BR", weight: 5, cities: ["São Paulo", "Rio de Janeiro"] },
  { code: "NL", weight: 4, cities: ["Amsterdam"] },
  { code: "ES", weight: 4, cities: ["Madrid", "Barcelona"] },
  { code: "AU", weight: 4, cities: ["Sydney", "Melbourne"] },
  { code: "JP", weight: 3, cities: ["Tokyo"] },
  { code: "AR", weight: 3, cities: ["Buenos Aires"] },
  { code: "SE", weight: 2, cities: ["Stockholm"] },
  { code: "PL", weight: 2, cities: ["Warsaw"] },
]

const devices = [
  {
    device: "desktop",
    weight: 64,
    browsers: ["chrome", "chrome", "chrome", "safari", "firefox", "edge"],
    systems: ["macos", "macos", "windows", "windows", "linux"],
    screens: ["1440x900", "1920x1080", "2560x1440", "1536x864"],
  },
  {
    device: "mobile",
    weight: 31,
    browsers: ["safari", "safari", "chrome", "chrome", "samsung"],
    systems: ["ios", "ios", "android", "android"],
    screens: ["390x844", "393x873", "412x915", "375x812"],
  },
  {
    device: "tablet",
    weight: 5,
    browsers: ["safari", "chrome"],
    systems: ["ios", "android"],
    screens: ["820x1180", "768x1024"],
  },
]

function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

function weighted<T extends { weight: number }>(items: T[], roll: number): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0)
  let cursor = roll * total
  for (const item of items) {
    cursor -= item.weight
    if (cursor <= 0) return item
  }
  return items.at(-1)!
}

function pick<T>(items: T[], roll: number): T {
  return items[Math.floor(roll * items.length) % items.length]!
}

const launchBoost = [160, 100, 50, 24]

const frames = {
  desktop: { vw: 1440, vh: 900, dw: 1440, dh: 3600 },
  mobile: { vw: 390, vh: 844, dw: 390, dh: 4800 },
  tablet: { vw: 820, vh: 1180, dw: 820, dh: 4000 },
} as const

const clickSpots = [
  { tag: "a", id: "nav-pricing", label: "Pricing", href: "/pricing", x: 0.52, y: 0.018, weight: 10 },
  { tag: "a", id: "nav-docs", label: "Docs", href: "/docs", x: 0.62, y: 0.018, weight: 5 },
  { tag: "a", id: "nav-product", label: "Product", href: "/product", x: 0.4, y: 0.018, weight: 6 },
  { tag: "button", id: "hero-start", label: "Get started", x: 0.16, y: 0.14, weight: 24 },
  { tag: "a", id: "hero-demo", label: "Book a demo", href: "/demo", x: 0.33, y: 0.145, weight: 11 },
  { tag: "button", id: "mid-cta", label: "Start free", x: 0.48, y: 0.42, weight: 16 },
  { tag: "a", id: "pricing-pro", label: "Choose Pro", href: "/signup", x: 0.68, y: 0.55, weight: 13 },
  { tag: "a", id: "footer-login", label: "Sign in", href: "/sign-in", x: 0.22, y: 0.9, weight: 4 },
  { tag: "div", id: "hero-art", label: "Hero image", x: 0.74, y: 0.16, weight: 7 },
  { tag: "p", id: "headline", label: "Headline", x: 0.28, y: 0.1, weight: 5 },
]

function launchVisitorsOn(day: number) {
  return launchBoost[day - launchDay] ?? 0
}

function visitorsOn(day: number, dayStartMs: number, random: () => number) {
  const growth = 6 + 36 * Math.pow(day / historyDays, 1.6)
  const weekday = new Date(dayStartMs).getUTCDay()
  const weekend = weekday === 0 || weekday === 6 ? 0.7 : 1
  return (
    Math.round(growth * weekend * (0.8 + random() * 0.4)) +
    launchVisitorsOn(day)
  )
}

function sessionKindForActor(actorType: string) {
  if (actorType === "agent") return "browser_agent"
  if (actorType === "crawler" || actorType === "bot") return "crawler_visit"
  return "browser_human"
}

export function buildSimulation(siteId: string, now = Date.now()) {
  const random = seeded(11)
  const events: Array<typeof event.$inferInsert> = []
  const props: Array<typeof eventProp.$inferInsert> = []
  const sessions: Array<typeof analyticsSession.$inferInsert> = []
  let signups = 0
  const dayStart = Math.floor(now / dayMs) * dayMs - historyDays * dayMs
  let visitorIndex = 0

  for (let day = 0; day <= historyDays; day += 1) {
    const count = visitorsOn(day, dayStart + day * dayMs, random)
    const launchVisitors = launchVisitorsOn(day)
    for (let n = 0; n < count; n += 1) {
      const index = visitorIndex++
      const channel =
        n < launchVisitors
          ? channels[pick(launchChannels, random())]!
          : weighted(channels, random())
      const country = weighted(countries, random())
      const device = weighted(devices, random())
      const automated = random() < 0.02
      const actorRoll = automated ? random() : 0
      const actorType = !automated
        ? "human"
        : actorRoll < 0.45
          ? "bot"
          : actorRoll < 0.8
            ? "crawler"
            : "agent"
      const actorProvider =
        actorType === "crawler"
          ? pick(["openai", "anthropic", "perplexity", "google"], random())
          : actorType === "agent"
            ? pick(["openai", "anthropic"], random())
            : actorType === "bot"
              ? pick(["pingdom", "curl", ""], random())
              : ""
      const visitorId = `${simVisitorPrefix}${index.toString(36)}`
      // analytics_session.id is global, so the site id keeps two simulations apart.
      const sessionId = `sim_ses_${siteId}_${index.toString(36)}`
      const sessionKind = sessionKindForActor(actorType)
      const visitStart =
        dayStart + day * dayMs + Math.round(random() * (dayMs - 10 * 60_000))
      if (visitStart > now - 60_000) continue
      let at = visitStart

      const landing = pick(channel.landings, random())
      const pages = [landing]
      const depth = random() < 0.42 ? 1 : 1 + Math.ceil(random() * 4)
      for (let page = 1; page < depth; page += 1) {
        pages.push(weighted(nextPages, random()).path)
      }

      const base = {
        siteId,
        visitorId,
        sessionId,
        journeyId: sessionId,
        sessionKind,
        taskId: "",
        referrerHost: channel.referrer,
        referrerPath: channel.referrer
          ? pick(referrerPaths[channel.referrer] ?? ["/"], random())
          : "",
        country: country.code,
        city: pick(country.cities, random()),
        browser: pick(device.browsers, random()),
        device: device.device,
        os: pick(device.systems, random()),
        screen: pick(device.screens, random()),
        actorType,
        actorProvider,
        ingestChannel: "browser",
        utmSource: channel.utmSource,
        utmMedium: channel.utmMedium,
        utmCampaign: channel.utmCampaign,
        utmContent: channel.utmContent,
        utmTerm: channel.utmTerm,
      }
      for (const path of pages) {
        events.push({
          ...base,
          id: newId(),
          timestamp: at,
          name: "pageview",
          path,
        })
        at += 20_000 + Math.round(random() * 100_000)
      }
      const endedAt = Math.max(visitStart, at - 20_000)
      const session = {
        id: sessionId,
        siteId,
        visitorId,
        journeyId: sessionId,
        sessionKind,
        actorType,
        actorProvider,
        ingestChannel: "browser",
        taskId: "",
        startedAt: visitStart,
        endedAt,
        eventCount: pages.length,
        pageviewCount: pages.length,
        entryPath: landing,
        exitPath: pages.at(-1) ?? landing,
        landingPath: landing,
      }
      sessions.push(session)
      if (actorType === "human" || actorType === "agent") {
        const recent = visitStart >= now - 30 * dayMs
        const homepage = landing === "/"
        const include =
          recent &&
          (actorType === "agent" || random() < (homepage ? 0.16 : 0.04))
        if (include) {
          const recorded = recordHeatmap(events, props, {
            base,
            path: landing,
            at: visitStart + 4_000,
            now,
            random,
            device: device.device,
          })
          session.eventCount += recorded.count
          session.endedAt = Math.max(session.endedAt, recorded.at)
        }
      }
      if (automated) continue

      const sawPricing = pages.includes("/pricing")
      if (random() > channel.signupRate * (sawPricing ? 2.4 : 0.8)) continue

      const signedUpAt = Math.min(at, now - 60_000)
      const signupId = newId()
      events.push({
        ...base,
        id: signupId,
        timestamp: signedUpAt,
        name: "signup",
        path: "/signup",
      })
      for (const [key, value] of Object.entries(pick(signupProps, random()))) {
        props.push({
          id: newId(),
          eventId: signupId,
          siteId,
          timestamp: signedUpAt,
          key,
          value,
        })
      }
      session.eventCount += 1
      session.endedAt = Math.max(session.endedAt, signedUpAt)
      session.exitPath = "/signup"

      signups += 1
    }
  }

  return { events, props, sessions, signups }
}

function recordHeatmap(
  events: Array<typeof event.$inferInsert>,
  props: Array<typeof eventProp.$inferInsert>,
  input: {
    base: Omit<typeof event.$inferInsert, "id" | "timestamp" | "name" | "path">
    path: string
    at: number
    now: number
    random: () => number
    device: string
  }
) {
  const frame = frameFor(input.device)
  const vp = `${frame.vw}x${frame.vh}`
  const doc = `${frame.dw}x${frame.dh}`
  let at = input.at
  let count = 0
  if (at >= input.now - 5_000) return { count, at }

  const clickCount = 3
  const rage = input.random() < 0.1
  const rageSpot = weighted(clickSpots, input.random())

  for (let index = 0; index < clickCount; index += 1) {
    if (at >= input.now - 5_000) break
    const spot = rage && index === 0 ? rageSpot : weighted(clickSpots, input.random())
    const burst = rage && index === 0 ? 3 : 1
    for (let hit = 0; hit < burst; hit += 1) {
      if (at >= input.now - 5_000) break
      const id = newId()
      const point = pointerPoint(frame, spot, input.random, burst > 1)
      events.push({
        ...input.base,
        id,
        timestamp: at,
        name: "auto_click",
        path: input.path,
      })
      addProps(props, input.base.siteId, id, at, {
        ...point,
        vp,
        doc,
        source: "pointer",
        tag: spot.tag,
        id: spot.id,
        label: spot.label,
        ...(spot.href ? { href: spot.href, role: "link" } : {}),
        ...(spot.tag === "button" ? { role: "button" } : {}),
      })
      count += 1
      const clickedAt = at
      at += burst > 1 ? 180 + Math.round(input.random() * 140) : 900 + Math.round(input.random() * 5_000)
      if (hit === burst - 1 && input.random() < 0.08 && at < input.now - 5_000) {
        const errorId = newId()
        const errorAt = Math.min(input.now - 5_000, clickedAt + 500 + Math.round(input.random() * 900))
        events.push({
          ...input.base,
          id: errorId,
          timestamp: errorAt,
          name: "js_error",
          path: input.path,
        })
        addProps(props, input.base.siteId, errorId, errorAt, {
          message: "Script error after click",
          kind: "exception",
        })
        count += 1
      }
    }
  }

  if (at >= input.now - 5_000) return { count, at }

  const depthRoll = input.random()
  const maxDepth =
    depthRoll < 0.12 ? 25 : depthRoll < 0.38 ? 50 : depthRoll < 0.7 ? 75 : depthRoll < 0.9 ? 90 : 100
  const scrollId = newId()
  events.push({
    ...input.base,
    id: scrollId,
    timestamp: at,
    name: "scroll_depth",
    path: input.path,
  })
  addProps(props, input.base.siteId, scrollId, at, {
    depth: String(maxDepth),
    max: String(maxDepth),
    final: "true",
    vp,
    doc,
  })
  count += 1
  at += 1_200

  if (at >= input.now - 5_000) return { count, at }
  const attentionId = newId()
  events.push({
    ...input.base,
    id: attentionId,
    timestamp: at,
    name: "attention",
    path: input.path,
  })
  addProps(props, input.base.siteId, attentionId, at, {
    bands: attentionBands(input.random, maxDepth),
    vp,
    doc,
  })
  count += 1
  at += 1_000
  return { count, at }
}

function frameFor(device: string) {
  if (device === "mobile" || device === "tablet" || device === "desktop") {
    return frames[device]
  }
  return frames.desktop
}

function pointerPoint(
  frame: { vw: number; vh: number; dw: number; dh: number },
  spot: (typeof clickSpots)[number],
  random: () => number,
  tight: boolean
) {
  const spread = tight ? 16 : 48
  const docX = clamp(spot.x * frame.dw + (random() - 0.5) * spread, 8, frame.dw - 8)
  const docY = clamp(spot.y * frame.dh + (random() - 0.5) * spread, 8, frame.dh - 8)
  let y = docY
  let sy = 0
  if (y > frame.vh - 24) {
    y = frame.vh * 0.58
    sy = docY - y
  }
  return {
    x: String(Math.round(Math.min(frame.vw - 8, docX))),
    y: String(Math.round(y)),
    sx: "0",
    sy: String(Math.round(Math.max(0, sy))),
  }
}

function attentionBands(random: () => number, maxDepth: number) {
  const bands: number[] = []
  for (let index = 0; index < 20; index += 1) {
    const depth = index * 5
    if (depth > maxDepth + 5) {
      bands.push(Math.round(random() * 180))
      continue
    }
    const hero = Math.abs(depth - 15) < 10 ? 2.1 : 1
    const pricing = Math.abs(depth - 50) < 10 ? 1.5 : 1
    const fade = depth < 30 ? 1.25 : 0.65
    bands.push(Math.round((600 + random() * 2200) * hero * pricing * fade))
  }
  return bands.join(",")
}

function addProps(
  props: Array<typeof eventProp.$inferInsert>,
  siteId: string,
  eventId: string,
  timestamp: number,
  values: Record<string, string>
) {
  for (const [key, value] of Object.entries(values)) {
    props.push({ id: newId(), eventId, siteId, timestamp, key, value })
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
