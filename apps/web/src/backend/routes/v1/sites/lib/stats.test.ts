import { Database as SQLite } from "bun:sqlite"
import { afterAll, expect, test } from "bun:test"
import { and, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/sqlite-proxy"

import { event } from "../../../../db/schema"
import type { Database } from "../../../../lib/db"
import { sourceFor } from "../../../../lib/source"
import { loadActivity } from "../../activity/lib/feed"
import { loadFunnelReport } from "./funnels"
import { loadAiReport } from "./ai"
import {
  goalVisitorIncludedCondition,
  loadGoalSeries,
  loadTrafficGoals,
  visitorAudience,
} from "./conversions"
import { eventRangeWhere } from "./range"
import {
  actorCondition,
  loadChartRates,
  loadBreakdownRows,
  siteWhere,
  sourceCondition,
  sourceSql,
} from "./stats"

const sqlite = new SQLite(":memory:")
afterAll(() => sqlite.close())

const scope = `with
  sample(id, visitor_id, name, actor_type, browser, referrer_host, utm_source, site_id, timestamp) as (
    values
      (1,'a','pageview','human','chrome','chat.mistral.ai','','site',1),
      (2,'a','pageview','human','chrome','grok.com','','site',2),
      (3,'a','signup','human','chrome','','','site',3),
      (4,'a','signup','human','chrome','','','site',4),
      (5,'b','pageview','human','safari','google.com','ChatGPT.com','site',5),
      (6,'c','signup','human','chrome','','','site',6),
      (7,'d','pageview','crawler','','','','site',7),
      (8,'e','pageview','human','bot','grok.com','','site',8),
      (9,'b','signup','human','chrome','','','other',9),
      (10,'b','signup','human','chrome','','','site',10)
  ),
  event as (
    select *, '' simulation_id, '' actor_provider, 0 actor_verified,
      visitor_id session_id, 'browser_human' session_kind, '/' path, '' country, '' city, '' os, '' device from sample
  ),
  event_prop(event_id,site_id,timestamp,key,value) as (select null,null,null,null,null where 0),
  visitor(site_id,anonymous_id,first_utm_source,first_referrer_host,first_seen_at) as
    (select null,null,null,null,null where 0),
  analytics_session(id,started_at,ended_at,pageview_count,entry_path,site_id,simulation_id,landing_path) as
    (values ('a',1,21,2,'/','site','','/'), ('b',5,5,1,'/','site','','/')),
  site_conversion(id,site_id,kind,event_name,path_pattern,label,created_at) as
    (values ('goal','site','event','signup','','Signup',1))
`

const db = drizzle(async (query, params) => {
  expect(params.length).toBeLessThanOrEqual(100)
  return { rows: sqlite.query(scope + query).values(...params) }
}) as unknown as Database
const range = { start: 1, end: 10, grain: "day" as const }

test("traffic defaults to people, and all actors is explicit", async () => {
  const count = async (actor?: string) => {
    const [row] = await db
      .select({ views: sql<number>`count(*)` })
      .from(event)
      .where(siteWhere("site", range, { actor }))
    return row?.views
  }
  expect(await count()).toBe(3)
  expect(await count("all")).toBe(5)
  expect(await count("crawler")).toBe(1)
})

test("source filters match the displayed channel, including UTM precedence", async () => {
  const rows = await db
    .select({
      channel: sourceSql(),
      host: event.referrerHost,
      utm: event.utmSource,
    })
    .from(event)
    .where(siteWhere("site", range, {}))
  for (const row of rows) expect(row.channel).toBe(sourceFor(row.utm, row.host))
  const filtered = await db
    .select({ id: event.id })
    .from(event)
    .where(
      and(
        siteWhere("site", range, {}),
        sourceCondition("chatgpt\nmistral"),
        sourceCondition("google", "not_contains")
      )
    )
  expect(filtered.map((row) => row.id)).toEqual([1, 5])
})

test("goals and chart count only visitors in the eligible traffic audience", async () => {
  const audience = siteWhere("site", range, {})
  const where = and(
    eventRangeWhere("site", range),
    actorCondition({}),
    visitorAudience(audience)
  )
  const [goal] = await loadTrafficGoals(db, "site", where, 2)
  expect(goal).toMatchObject({ uniques: 1, total: 2, conversionRate: 0.5 })
  const [point] = await loadGoalSeries(
    db,
    where,
    range,
    sql`${event.name} = 'signup'`
  )
  expect(point).toMatchObject({ visitors: 1, views: 2 })
})

test("AI totals deduplicate across providers and agree with the page report", async () => {
  const report = await loadAiReport(db, { siteId: "site", range })
  expect(report.summary).toMatchObject({
    aiReferrals: 2,
    aiConversions: 1,
    aiConversionRate: 0.5,
    searchReferrals: 0,
  })
  expect(report.providers.filter((row) => row.referrals > 0)).toHaveLength(3)
  const [page] = await loadBreakdownRows(db, {
    breakdown: "ai_funnel",
    where: siteWhere("site", range, { breakdown: "ai_funnel" }),
    range,
    filters: {},
  })
  expect(page).toMatchObject({ aiReferrals: 2, humanVisitors: 2, aiFetches: 1 })
})

test("activity lists a signup once and pageviews only in the pageview tab", async () => {
  const all = await loadActivity(db, "site", range, { type: "all" })
  expect(all.items.map((row) => row.id)).toEqual([6, 5, 4, 3, 2, 1])
  const pages = await loadActivity(db, "site", range, { type: "pageviews" })
  expect(pages.items.map((row) => row.id)).toEqual([5, 2, 1])
})

test("a source-selected visitor can finish a funnel on a different page or source", async () => {
  const audience = siteWhere("site", range, {}, [sourceCondition("mistral")])
  const where = and(
    eventRangeWhere("site", range),
    actorCondition({}),
    visitorAudience(audience)
  )
  const report = await loadFunnelReport(db, where, [
    {
      position: 0,
      conversionId: "home",
      kind: "page",
      label: "Home",
      pathPattern: "/",
      eventName: "",
    },
    {
      position: 1,
      conversionId: "goal",
      kind: "event",
      label: "Signup",
      pathPattern: "",
      eventName: "signup",
    },
  ])
  expect(report.steps.map((row) => row.visitors)).toEqual([1, 1])
})

test("bounce uses whole visits and duration only includes measured visits", async () => {
  const rates = await loadChartRates(
    db,
    "site",
    range,
    siteWhere("site", range, {})
  )
  expect(rates.bounceRate).toBe(50)
  expect(rates.bounce.get(0)).toBe(50)
  expect(rates.averageDurationMs).toBe(20)
  const filtered = await loadChartRates(
    db,
    "site",
    range,
    siteWhere("site", range, {}, [sourceCondition("mistral")])
  )
  expect(filtered.bounceRate).toBe(0)
  const missing = await loadChartRates(
    db,
    "site",
    range,
    siteWhere("site", range, { actor: "crawler" })
  )
  expect(missing.bounceRate).toBeNull()
  expect(missing.averageDurationMs).toBeNull()
})

test("entry and exit use the entire matching visit even with a path filter", async () => {
  const paths = scope.replace(
    "'/' path",
    "case id when 1 then '/start' when 2 then '/end' else '/other' end path"
  )
  const database = drizzle(async (query, params) => ({
    rows: sqlite.query(paths + query).values(...params),
  })) as unknown as Database
  for (const breakdown of ["entry", "exit"] as const) {
    const filters = { path: breakdown === "entry" ? "/end" : "/start" }
    const rows = await loadBreakdownRows(database, {
      breakdown,
      range,
      where: siteWhere("site", range, filters),
      filters,
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      series: breakdown === "entry" ? "/start" : "/end",
      visitors: 1,
      sessions: 1,
      views: 1,
    })
  }
})

test("a later referral cannot claim an earlier signup", async () => {
  const late = scope.replace("'grok.com','','site',2", "'grok.com','','site',7")
  const database = drizzle(async (query, params) => ({
    rows: sqlite.query(late + query).values(...params),
  })) as unknown as Database
  const audience = siteWhere("site", range, {}, [sourceCondition("grok")])
  const where = and(
    eventRangeWhere("site", range),
    actorCondition({}),
    visitorAudience(audience)
  )
  const [goal] = await loadTrafficGoals(database, "site", where, 1)
  expect(goal).toMatchObject({ total: 0, uniques: 0, conversionRate: 0 })
  const report = await loadAiReport(database, { siteId: "site", range })
  expect(
    report.providers.find((row) => row.source === "grok")?.conversions
  ).toBe(0)
  expect(
    report.providers.find((row) => row.source === "mistral")?.conversions
  ).toBe(1)
})

test("multiple goals share a query and preserve repeat conversions", async () => {
  let queries = 0
  const goals = scope.replace(
    ",'Signup',1))",
    ",'Signup',1),('page','site','page','','/*','Any page',2))"
  )
  const database = drizzle(async (query, params) => {
    queries++
    return { rows: sqlite.query(goals + query).values(...params) }
  }) as unknown as Database
  const audience = siteWhere("site", range, {})
  const where = and(
    eventRangeWhere("site", range),
    actorCondition({}),
    visitorAudience(audience)
  )
  const rows = await loadTrafficGoals(database, "site", where, 2)
  expect(queries).toBe(2)
  expect(rows).toMatchObject([
    { id: "page", uniques: 2, total: 3, conversionRate: 1 },
    { id: "goal", uniques: 1, total: 2, conversionRate: 0.5 },
  ])
})

test("a visitor can appear in multiple channels but only once in the period", async () => {
  const where = siteWhere("site", range, {})
  const rows = await loadBreakdownRows(db, {
    breakdown: "source",
    range,
    where,
    filters: {},
  })
  expect(rows.map((row) => row.series).sort()).toEqual([
    "chatgpt",
    "grok",
    "mistral",
  ])
  const [bucket] = await loadBreakdownRows(db, {
    breakdown: undefined,
    range,
    where,
    filters: {},
  })
  expect(bucket).toMatchObject({ views: 3, visitors: 2, sessions: 2 })
})

test("site summaries include the first partial hour and count online visitors across event types", async () => {
  const { loadSiteSummaries } = await import("./summary")
  const hour = 3600000
  const now = 24 * hour + 500
  const summaryScope = `with site(id, workspace_id) as (values ('busy','ws'),('quiet','ws'),('other','elsewhere')),
  event(id,site_id,visitor_id,timestamp,name,actor_type,browser,simulation_id) as (
    values ('1','busy','a',499,'pageview','human','chrome',''),
           ('2','busy','b',500,'pageview','human','chrome',''),
           ('3','busy','b',${now - 1000},'pageview','human','chrome',''),
           ('4','busy','c',${now - 500},'signup','human','chrome',''),
           ('5','busy','d',${now},'pageview','human','chrome',''),
           ('6','busy','e',${now - 1},'pageview','crawler','',''),
           ('7','other','b',${now - 1},'pageview','human','chrome','')
  ) `
  let queries = 0
  const database = drizzle(async (query, params) => {
    queries++
    return { rows: sqlite.query(summaryScope + query).values(...params) }
  }) as unknown as Database
  const summaries = await loadSiteSummaries(database, "ws", now, "24h")
  expect(queries).toBe(3)
  expect(summaries).toHaveLength(2)
  const busy = summaries.find((row) => row.siteId === "busy")!
  expect(busy).toMatchObject({
    visitors: 1,
    previousVisitors: 1,
    views: 2,
    online: 2,
    hasEvents: true,
  })
  expect(busy.points[0]).toBe(1)
  expect(busy.points[23]).toBe(1)
  expect(summaries.find((row) => row.siteId === "quiet")?.hasEvents).toBe(false)
})

test("a goal-selected funnel keeps steps after the qualifying goal", async () => {
  const where = and(eventRangeWhere("site", range), actorCondition({}))
  const rows = await db
    .select({ stamp: event.timestamp })
    .from(event)
    .where(
      and(
        where,
        goalVisitorIncludedCondition(
          where,
          sql`${event.referrerHost} = 'grok.com'`
        )
      )
    )
    .orderBy(event.timestamp)
  expect(rows).toHaveLength(4)
})
