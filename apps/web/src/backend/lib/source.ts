const knownReferrers: Array<[RegExp, string]> = [
  // AI chat referrers before broad google/bing so gemini.google.com ≠ google.
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "chatgpt"],
  [/^gemini\.google\.com$/, "gemini"],
  [/^bard\.google\.com$/, "gemini"],
  [/(^|\.)claude\.ai$/, "claude"],
  [/(^|\.)perplexity\.ai$/, "perplexity"],
  [/(^|\.)copilot\.microsoft\.com$/, "copilot"],
  [/^meta\.ai$/, "meta ai"],
  [/(^|\.)mistral\.ai$/, "mistral"],
  [/(^|\.)grok\.com$/, "grok"],
  [/(^|\.)google\./, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "twitter"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/^news\.ycombinator\.com$/, "hacker news"],
  [/(^|\.)producthunt\.com$/, "product hunt"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "facebook"],
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)youtube\.com$/, "youtube"],
]

export function sourceFor(utmSource: string, referrerHost: string) {
  if (utmSource) {
    const normalized = utmSource.toLowerCase()
    for (const [pattern, name] of knownReferrers) {
      if (pattern.test(normalized)) return name
    }
    return normalized
  }
  if (!referrerHost) return "direct"
  for (const [pattern, name] of knownReferrers) {
    if (pattern.test(referrerHost)) return name
  }
  return referrerHost
}
