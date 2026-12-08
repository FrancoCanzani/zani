import { getName, registerLocale } from "i18n-iso-countries"
import enLocale from "i18n-iso-countries/langs/en.json"

import type { Breakdown } from "./panels"

registerLocale(enLocale)

const sourceLabels: Record<string, string> = {
  direct: "Direct",
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
  perplexity: "Perplexity",
  copilot: "Copilot",
  "meta ai": "Meta AI",
  mistral: "Mistral",
  grok: "Grok",
  google: "Google",
  bing: "Bing",
  duckduckgo: "DuckDuckGo",
  twitter: "X / Twitter",
  reddit: "Reddit",
  "hacker news": "Hacker News",
  "product hunt": "Product Hunt",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  github: "GitHub",
  youtube: "YouTube",
  newsletter: "Newsletter",
  email: "Email",
}

const actorTypeLabels: Record<string, string> = {
  human: "Human",
  agent: "Agent",
  crawler: "Crawler",
  bot: "Bot",
  unknown: "Unknown",
}

const actorProviderLabels: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  perplexity: "Perplexity",
  google: "Google",
  microsoft: "Microsoft",
  apple: "Apple",
  meta: "Meta",
  mistral: "Mistral",
  xai: "xAI",
  amazon: "Amazon",
  exa: "Exa",
  you: "You.com",
  moonshot: "Moonshot",
  cohere: "Cohere",
  commoncrawl: "Common Crawl",
  allenai: "AllenAI",
  diffbot: "Diffbot",
  x: "X",
  linkedin: "LinkedIn",
  discord: "Discord",
  slack: "Slack",
  telegram: "Telegram",
  duckduckgo: "DuckDuckGo",
  yandex: "Yandex",
  baidu: "Baidu",
  bytedance: "ByteDance",
  huawei: "Huawei",
  semrush: "Semrush",
  ahrefs: "Ahrefs",
  majestic: "Majestic",
  moz: "Moz",
  "archive.org": "Internet Archive",
  pingdom: "Pingdom",
  uptimerobot: "UptimeRobot",
  curl: "curl",
}

const actorPurposeLabels: Record<string, string> = {
  user_retrieval: "Live user fetch",
  search_index: "Search indexing",
  training_crawl: "Training crawl",
  social_preview: "Social preview",
  seo_crawl: "SEO crawl",
  monitoring: "Monitoring",
  generic: "Automated",
}

const httpStatusLabels: Record<string, string> = {
  "200": "200 OK",
  "204": "204 No content",
  "301": "301 Redirect",
  "302": "302 Redirect",
  "304": "304 Not modified",
  "401": "401 Unauthorized",
  "403": "403 Blocked",
  "404": "404 Not found",
  "429": "429 Rate limited",
  "500": "500 Server error",
  "502": "502 Bad gateway",
  "503": "503 Unavailable",
}

export function dimensionLabel(dimension: Breakdown, value: string) {
  if (!value) return dimension === "source" ? "Direct" : "(none)"
  if (dimension === "country") return getName(value, "en") ?? value
  if (dimension === "source") return sourceLabels[value] ?? value
  if (dimension === "actor_type") return actorTypeLabels[value] ?? value
  if (dimension === "actor_provider") return actorProviderLabels[value] ?? value
  if (dimension === "actor_purpose") return actorPurposeLabels[value] ?? value
  if (dimension === "http_status") return httpStatusLabels[value] ?? value
  return value
}
