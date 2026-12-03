import { describe, expect, test } from "bun:test"

import { ipInAnyCidr, ipInCidr, parseIpv4 } from "./ip"

describe("ip helpers", () => {
  test("parses ipv4", () => {
    expect(parseIpv4("20.171.206.5")).toBe(((20 << 24) | (171 << 16) | (206 << 8) | 5) >>> 0)
    expect(parseIpv4("256.0.0.1")).toBeNull()
  })

  test("matches ipv4 cidr", () => {
    expect(ipInCidr("20.171.206.5", "20.171.206.0/24")).toBe(true)
    expect(ipInCidr("20.171.207.5", "20.171.206.0/24")).toBe(false)
    expect(ipInCidr("203.0.113.7", "203.0.113.0/24")).toBe(true)
  })

  test("matches ipv6 cidr", () => {
    expect(ipInCidr("2001:db8::1", "2001:db8::/32")).toBe(true)
    expect(ipInCidr("2001:db9::1", "2001:db8::/32")).toBe(false)
  })

  test("matches any cidr list", () => {
    expect(
      ipInAnyCidr("52.230.152.10", ["20.171.206.0/24", "52.230.152.0/24"])
    ).toBe(true)
    expect(ipInAnyCidr("1.2.3.4", ["20.171.206.0/24", "52.230.152.0/24"])).toBe(
      false
    )
  })
})
