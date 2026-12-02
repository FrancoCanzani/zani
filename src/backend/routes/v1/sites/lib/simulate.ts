import type { event, eventProp } from "../../../../db/schema"
import { newId } from "../../../../lib/utils"

const dayMs = 24 * 60 * 60 * 1000
const historyDays = 180
const launchDay = 128

export const simVisitorPrefix = "sim_vis_"
export const batchSize = 50

const referrerPaths: Record<string, string[]> = {
  "google.com": ["/search", "/url"],
  "news.ycombinator.com": ["/item", "/news", "/show"],
  "producthunt.com": ["/posts/zani", "/"],
  "reddit.com": ["/r/SaaS/comments", "/r/indiehackers/comments"],
  "t.co": ["/k3x9", "/p2m1"],
  "github.com": ["/franco/zani", "/trending"],
}

const customEvents: Array<{
  name: string
  path: string
  rate: number
  props: Array<Record<string, string>>
}> = [
  {
    name: "signup",
    path: "/signup",
    rate: 0.04,
    props: [
      { plan: "free", place: "hero" },
      { plan: "free", place: "pricing" },
      { plan: "pro", place: "pricing" },
      { plan: "free", place: "docs" },
    ],
  },
  {
    name: "cta_click",
    path: "/pricing",
    rate: 0.08,
    props: [
      { place: "hero", label: "start_trial" },
      { place: "pricing", label: "upgrade" },
      { place: "nav", label: "docs" },
    ],
  },
  {
    name: "feature_used",
    path: "/docs",
    rate: 0.06,
    props: [
      { feature: "install", step: "1" },
      { feature: "events", step: "2" },
      { feature: "breakdowns", step: "3" },
    ],
  },
]

type Channel = {
  weight: number
  referrer: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
  utmContent: string
  utmTerm: string
  landings: string[]
}

function channel(
  weight: number,
  referrer: string,
  landings: string[],
  utms: Partial<Omit<Channel, "weight" | "referrer" | "landings">> = {}
): Channel {
  return {
    weight,
    referrer,
    landings,
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    utmContent: "",
    utmTerm: "",
    ...utms,
  }
}

const channels: Channel[] = [
  channel(30, "google.com", ["/blog/privacy-analytics", "/compare/plausible", "/docs", "/"]),
  channel(20, "", ["/", "/", "/pricing", "/docs"]),
  channel(9, "reddit.com", ["/", "/blog/privacy-analytics"]),
  channel(5, "news.ycombinator.com", ["/", "/blog/privacy-analytics"]),
  channel(3, "producthunt.com", ["/"]),
  channel(8, "t.co", ["/", "/pricing"], {
    utmSource: "twitter", utmMedium: "social", utmCampaign: "launch", utmContent: "thread",
  }),
  channel(5, "", ["/blog/privacy-analytics", "/changelog"], {
    utmSource: "newsletter", utmMedium: "email", utmCampaign: "weekly", utmContent: "header",
  }),
  channel(6, "google.com", ["/pricing", "/"], {
    utmSource: "google", utmMedium: "cpc", utmCampaign: "brand", utmContent: "ad1", utmTerm: "web analytics",
  }),
  channel(5, "chatgpt.com", ["/", "/compare/plausible", "/docs"]),
  channel(4, "github.com", ["/docs", "/docs/install"]),
  channel(3, "bing.com", ["/", "/blog/privacy-analytics"]),
  channel(2, "linkedin.com", ["/", "/about"]),
]

const launchChannels = [3, 4, 5]
const launchBoost = [380, 240, 120, 60]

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
  { code: "US", weight: 34, cities: ["New York", "San Francisco", "Austin", "Seattle"] },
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

function launchVisitorsOn(day: number) {
  return launchBoost[day - launchDay] ?? 0
}

function visitorsOn(day: number, dayStartMs: number, random: () => number) {
  const growth = 14 + 90 * Math.pow(day / historyDays, 1.6)
  const weekday = new Date(dayStartMs).getUTCDay()
  const weekend = weekday === 0 || weekday === 6 ? 0.7 : 1
  return (
    Math.round(growth * weekend * (0.8 + random() * 0.4)) +
    launchVisitorsOn(day)
  )
}

export function buildSimulateRows(siteId: string, now = Date.now()) {
  const random = seeded(11)
  const events: Array<typeof event.$inferInsert> = []
  const props: Array<typeof eventProp.$inferInsert> = []
  const dayStart = Math.floor(now / dayMs) * dayMs - historyDays * dayMs
  let visitorIndex = 0

  for (let day = 0; day <= historyDays; day += 1) {
    const count = visitorsOn(day, dayStart + day * dayMs, random)
    const launchVisitors = launchVisitorsOn(day)
    for (let n = 0; n < count; n += 1) {
      const index = visitorIndex++
      const ch =
        n < launchVisitors
          ? channels[pick(launchChannels, random())]!
          : weighted(channels, random())
      const country = weighted(countries, random())
      const device = weighted(devices, random())
      const bot = random() < 0.02
      const visitorId = `${simVisitorPrefix}${index.toString(36)}`
      const sessionId = `sim_ses_${index.toString(36)}`
      const visitStart =
        dayStart + day * dayMs + Math.round(random() * (dayMs - 10 * 60_000))
      if (visitStart > now - 60_000) continue
      let at = visitStart

      const pages = [pick(ch.landings, random())]
      const depth = random() < 0.42 ? 1 : 1 + Math.ceil(random() * 4)
      for (let page = 1; page < depth; page += 1) {
        pages.push(weighted(nextPages, random()).path)
      }

      const base = {
        siteId,
        visitorId,
        sessionId,
        referrerHost: ch.referrer,
        referrerPath: ch.referrer
          ? pick(referrerPaths[ch.referrer] ?? ["/"], random())
          : "",
        country: country.code,
        city: pick(country.cities, random()),
        browser: bot ? "bot" : pick(device.browsers, random()),
        device: device.device,
        os: pick(device.systems, random()),
        screen: pick(device.screens, random()),
        utmSource: ch.utmSource,
        utmMedium: ch.utmMedium,
        utmCampaign: ch.utmCampaign,
        utmContent: ch.utmContent,
        utmTerm: ch.utmTerm,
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
      if (bot) continue

      for (const custom of customEvents) {
        if (random() > custom.rate) continue
        const eventId = newId()
        const stamped = Math.min(at, now - 60_000)
        events.push({
          ...base,
          id: eventId,
          timestamp: stamped,
          name: custom.name,
          path: custom.path,
        })
        for (const [key, value] of Object.entries(pick(custom.props, random()))) {
          props.push({
            id: newId(),
            eventId,
            siteId,
            timestamp: stamped,
            key,
            value,
          })
        }
        at = stamped + 5_000
      }
    }
  }

  return { events, props }
}
