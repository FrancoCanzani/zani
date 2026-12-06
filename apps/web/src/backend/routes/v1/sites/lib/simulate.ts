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
      const automated = random() < 0.06
      const actorRoll = automated ? random() : 0
      const actorType = !automated
        ? "human"
        : actorRoll < 0.48
          ? "crawler"
          : actorRoll < 0.84
            ? "agent"
            : "bot"
      const actorProvider =
        actorType === "crawler"
          ? pick(["openai", "anthropic", "perplexity", "google"], random())
          : actorType === "agent"
            ? pick(["openai", "anthropic", "perplexity"], random())
            : actorType === "bot"
              ? pick(["pingdom", "uptimerobot", ""], random())
              : ""
      const actorVerified =
        (actorType === "crawler" || actorType === "agent") &&
        actorProvider !== "" &&
        random() < 0.72
          ? 1
          : 0
      const actorPurpose =
        actorType === "agent"
          ? "user_retrieval"
          : actorType === "crawler"
            ? random() < 0.55
              ? "search_index"
              : "training_crawl"
            : actorType === "bot"
              ? "monitoring"
              : ""
      const httpStatus = automated
        ? (() => {
            const roll = random()
            if (roll < 0.84) return "200"
            if (roll < 0.92) return "403"
            if (roll < 0.96) return "429"
            return "404"
          })()
        : ""
      const visitorId = `${simVisitorPrefix}${index.toString(36)}`
      // analytics_session.id is global, so the site id keeps two simulations apart.
      const sessionId = `sim_ses_${siteId}_${index.toString(36)}`
      const sessionKind = sessionKindForActor(actorType)
      const visitStart =
        dayStart + day * dayMs + Math.round(random() * (dayMs - 10 * 60_000))
      if (visitStart > now - 60_000) continue
      let at = visitStart

      const aiDiscoveryPages = ["/llms.txt", "/robots.txt", "/sitemap.xml"]
      const landing =
        automated && random() < 0.14
          ? pick(aiDiscoveryPages, random())
          : pick(channel.landings, random())
      const pages = [landing]
      const depth = automated
        ? 1
        : random() < 0.42
          ? 1
          : 1 + Math.ceil(random() * 4)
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
        actorVerified,
        ingestChannel: automated ? "server" : "browser",
        utmSource: channel.utmSource,
        utmMedium: channel.utmMedium,
        utmCampaign: channel.utmCampaign,
        utmContent: channel.utmContent,
        utmTerm: channel.utmTerm,
      }
      for (const path of pages) {
        const pageEventId = newId()
        events.push({
          ...base,
          id: pageEventId,
          timestamp: at,
          name: "pageview",
          path,
        })
        if (actorPurpose) {
          props.push({
            id: newId(),
            eventId: pageEventId,
            siteId,
            timestamp: at,
            key: "$actor_purpose",
            value: actorPurpose,
          })
        }
        if (httpStatus) {
          props.push({
            id: newId(),
            eventId: pageEventId,
            siteId,
            timestamp: at,
            key: "$http_status",
            value: httpStatus,
          })
        }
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
        actorVerified,
        ingestChannel: automated ? "server" : "browser",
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
