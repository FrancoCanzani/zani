import { sql, type SQL } from "drizzle-orm"

export const aiSources = [
  "chatgpt",
  "claude",
  "perplexity",
  "gemini",
  "copilot",
  "meta ai",
  "mistral",
  "grok",
] as const

type Rule = [domain: string, channel: string, match?: "exact" | "regional"]

const rules: Rule[] = [
  ["chatgpt.com", "chatgpt"],
  ["openai.com", "chatgpt"],
  ["gemini.google.com", "gemini", "exact"],
  ["bard.google.com", "gemini", "exact"],
  ["claude.ai", "claude"],
  ["perplexity.ai", "perplexity"],
  ["copilot.microsoft.com", "copilot"],
  ["meta.ai", "meta ai", "exact"],
  ["mistral.ai", "mistral"],
  ["grok.com", "grok"],
  ["google.", "google", "regional"],
  ["bing.com", "bing"],
  ["duckduckgo.com", "duckduckgo"],
  ["t.co", "twitter"],
  ["twitter.com", "twitter"],
  ["x.com", "twitter"],
  ["reddit.com", "reddit"],
  ["news.ycombinator.com", "hacker news", "exact"],
  ["producthunt.com", "product hunt"],
  ["linkedin.com", "linkedin"],
  ["lnkd.in", "linkedin", "exact"],
  ["facebook.com", "facebook"],
  ["fb.com", "facebook", "exact"],
  ["github.com", "github"],
  ["youtube.com", "youtube"],
]

export function sourceFor(utmSource: string, referrerHost: string) {
  const value = (utmSource || referrerHost).toLowerCase()
  for (const [domain, channel, match] of rules) {
    if (match === "regional") {
      if (("." + value).includes("." + domain)) return channel
    } else if (
      value === domain ||
      (match !== "exact" && value.endsWith("." + domain))
    ) {
      return channel
    }
  }
  return value || "direct"
}

export function sourceExpression(utmSource: SQL, referrerHost: SQL) {
  const value = sql`lower(coalesce(nullif(${utmSource}, ''), ${referrerHost}))`
  // Inline only the static registry to stay within D1's bound parameter limit.
  const cases = rules.map(([domain, channel, match]) => {
    const condition =
      match === "regional"
        ? sql`instr('.' || ${value}, ${"." + domain}) > 0`
        : match === "exact"
          ? sql`${value} = ${domain}`
          : sql`${value} = ${domain} or ${value} like ${"%." + domain}`
    return sql`when ${condition} then ${channel}`.inlineParams()
  })
  return sql<string>`case ${sql.join(cases, sql` `)} else coalesce(nullif(${value}, ''), 'direct') end`
}
