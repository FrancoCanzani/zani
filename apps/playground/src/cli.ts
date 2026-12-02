import { runBrowserSimulation } from "./runner"

function arg(name: string) {
  const prefix = `--${name}=`
  const hit = process.argv.find((value) => value.startsWith(prefix))
  return hit ? hit.slice(prefix.length) : undefined
}

function flag(name: string) {
  return process.argv.includes(`--${name}`)
}

async function main() {
  const api = arg("api") || process.env.ZANI_API || "http://localhost:5173"
  const siteId = arg("site") || process.env.ZANI_SITE_ID
  const simulationId = arg("simulation") || process.env.ZANI_SIMULATION_ID
  const token = arg("token") || process.env.ZANI_RUNNER_TOKEN
  const baseUrl = arg("base-url") || process.env.ZANI_BASE_URL
  const collectRewrite =
    arg("collect-rewrite") || process.env.ZANI_COLLECT_REWRITE
  const headed = flag("headed")

  if (!siteId || !simulationId || !token) {
    console.error(`Usage:
  bun run --cwd apps/playground start -- \\
    --api=http://localhost:5173 \\
    --site=<siteId> \\
    --simulation=<simulationId> \\
    --token=<runnerToken> \\
    [--base-url=https://example.com] \\
    [--collect-rewrite=http://localhost:5173/api/v1/collect] \\
    [--headed]

Runner auth uses /api/v1/playground/* with x-runner-token (no session cookie).

Browser modes (human / browser_agent) run here with Playwright.
Crawler and server modes execute inside the Worker — no runner needed.`)
    process.exit(1)
  }

  await runBrowserSimulation({
    apiBase: api.replace(/\/$/, ""),
    siteId,
    simulationId,
    token,
    baseUrl,
    collectRewrite,
    headed,
  })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
