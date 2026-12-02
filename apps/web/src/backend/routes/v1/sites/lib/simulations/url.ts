export function resolveScenarioUrl(baseUrl: string, path: string): URL {
  const base = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`)
  const relative = path.replace(/^\//, "")
  return new URL(relative, base)
}
