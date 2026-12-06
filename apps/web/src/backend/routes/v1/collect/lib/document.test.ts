import { describe, expect, test } from "bun:test"

import { isDocumentPath } from "./document"

describe("isDocumentPath", () => {
  test("accepts standard page routes and AI discovery files", () => {
    expect(isDocumentPath("/")).toBe(true)
    expect(isDocumentPath("/pricing")).toBe(true)
    expect(isDocumentPath("/llms.txt")).toBe(true)
    expect(isDocumentPath("/llms-full.txt")).toBe(true)
    expect(isDocumentPath("/robots.txt")).toBe(true)
    expect(isDocumentPath("/sitemap.xml")).toBe(true)
    expect(isDocumentPath("/sitemap-0.xml")).toBe(true)
  })

  test("ignores static assets and unrelated text files", () => {
    expect(isDocumentPath("/assets/app.js")).toBe(false)
    expect(isDocumentPath("/logo.svg")).toBe(false)
    expect(isDocumentPath("/docs/notes.txt")).toBe(false)
    expect(isDocumentPath("/api/feed.json")).toBe(false)
  })
})
