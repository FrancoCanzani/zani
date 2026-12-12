import { expect, test } from "bun:test"
import { sessionize, type SessionizeInput } from "./sessionize"
import { firstTouchFromBody, post } from "../post"

const input: SessionizeInput = {
  siteId: "site",
  secret: "test",
  now: 1,
  ip: "",
  userAgent: "",
  ingestChannel: "browser",
  actorType: "human",
  anonymousId: crypto.randomUUID(),
  clientSessionId: crypto.randomUUID(),
}

test("a session is scoped to the visitor, site and actor", async () => {
  const session = await sessionize(input)
  expect(await sessionize({ ...input, now: 12345, ip: "other" })).toEqual(
    session
  )
  for (const patch of [
    { siteId: "other" },
    { anonymousId: crypto.randomUUID() },
    { actorType: "agent" },
    { ingestChannel: "server" },
  ] as const) {
    expect((await sessionize({ ...input, ...patch })).sessionId).not.toBe(
      session.sessionId
    )
  }
})

test("an explicitly direct first touch stays direct after a campaign", () => {
  const body = {
    path: "/signup",
    firstPath: "/",
    utmSource: "launch",
    referrer: "https://news.test/",
  }
  expect(firstTouchFromBody(body, "site.test")).toMatchObject({
    firstUtmSource: "",
    firstReferrerHost: "",
  })
  expect(
    firstTouchFromBody(
      { path: "/", referrer: "https://www.site.test/" },
      "site.test"
    ).firstReferrerHost
  ).toBe("")
})

test("retries use the same event primary key and session updates share its batch", async () => {
  const batches: { sql: string; params: unknown[] }[][] = []
  const DB = {
    prepare(sql: string) {
      return {
        bind(...params: unknown[]) {
          return {
            sql,
            params,
            raw: async () =>
              sql.includes('from "site"')
                ? [["site", "ws", "name", "site.test", "hash", null, 0, null]]
                : [["site"]],
          }
        },
      }
    },
    async batch(statements: (typeof batches)[number]) {
      batches.push(statements)
      if (batches.length === 2) throw Error("duplicate")
      return statements.map(() => ({ success: true, results: [] }))
    },
  }
  const body = JSON.stringify({
    eventId: crypto.randomUUID(),
    name: "signup",
    path: "/",
    anonymousId: input.anonymousId,
    sessionId: input.clientSessionId,
    props: { plan: "starter" },
  })
  for (let i = 0; i < 2; i++) {
    const response = await post.request(
      "/",
      {
        method: "POST",
        body,
        headers: {
          "x-write-key": "key",
          origin: "https://site.test",
          "content-type": "application/json",
        },
      },
      { DB, BETTER_AUTH_SECRET: "test" }
    )
    expect(response.status).toBe(204)
  }
  expect(batches[0]).toHaveLength(4)
  expect(batches[0]![0]!.sql).toContain('insert into "event"')
  expect(batches[0]![0]!.params[0]).toBe(batches[1]![0]!.params[0])
})
