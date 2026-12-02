import type { ScenarioDefinition } from "./types"

const gptBot =
  "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)"
const claudeBot =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)"

export const scenarios: ScenarioDefinition[] = [
  {
    id: "human-browse",
    name: "Human browsing",
    description: "Visit home, pricing, and a docs-like path with a custom event.",
    mode: "human",
    initialPath: "/",
    actions: [
      { type: "goto", path: "/", note: "Open homepage" },
      { type: "wait", ms: 400 },
      { type: "goto", path: "/pricing", note: "Open pricing" },
      { type: "wait", ms: 400 },
      { type: "goto", path: "/docs", note: "Open docs" },
      {
        type: "track",
        name: "clicked_cta",
        path: "/docs",
        note: "Custom event",
      },
      { type: "goto", path: "/missing-page", note: "Hit 404 path" },
    ],
    expected: {
      minPageviews: 3,
      hasJourney: true,
      notes: ["Browser human session with multi-page journey"],
    },
  },
  {
    id: "agent-pricing-docs",
    name: "Browser agent: pricing and docs",
    description: "Goal-oriented agent visits pricing then documentation pages.",
    mode: "browser_agent",
    initialPath: "/",
    actions: [
      { type: "goto", path: "/", note: "Land" },
      { type: "goto", path: "/pricing", note: "Find pricing" },
      { type: "goto", path: "/docs", note: "Open docs hub" },
      { type: "goto", path: "/docs/getting-started", note: "Doc 1" },
      { type: "goto", path: "/docs/api", note: "Doc 2" },
      { type: "goto", path: "/docs/sdk", note: "Doc 3" },
    ],
    expected: {
      minPageviews: 5,
      hasJourney: true,
      notes: ["Self-reported browser agent via actor metadata"],
    },
  },
  {
    id: "agent-signup",
    name: "Browser agent: signup",
    description: "Agent navigates to signup and emits a signup conversion event.",
    mode: "browser_agent",
    initialPath: "/",
    actions: [
      { type: "goto", path: "/", note: "Land" },
      { type: "goto", path: "/pricing", note: "Review pricing" },
      { type: "goto", path: "/signup", note: "Open signup" },
      {
        type: "track",
        name: "signup",
        path: "/signup",
        note: "Configured conversion when defined",
      },
    ],
    expected: {
      minEvents: 1,
      conversionEvent: "signup",
      hasJourney: true,
      notes: ["Requires signup conversion definition for conversion analytics"],
    },
  },
  {
    id: "agent-404",
    name: "Browser agent: 404",
    description: "Agent follows a broken path and stops.",
    mode: "browser_agent",
    initialPath: "/",
    actions: [
      { type: "goto", path: "/", note: "Land" },
      { type: "goto", path: "/does-not-exist", note: "Broken link" },
      { type: "abandon", note: "Stop after inaccessible content" },
    ],
    expected: {
      minPageviews: 1,
      notes: ["Journey ends after missing page"],
    },
  },
  {
    id: "crawler-multi-page",
    name: "Crawler: multi-page",
    description: "GPTBot-style crawl across several paths without JavaScript.",
    mode: "crawler",
    initialPath: "/",
    actions: [
      {
        type: "server_event",
        collectType: "crawler",
        path: "/",
        userAgent: gptBot,
        actorType: "crawler",
        actorProvider: "openai",
        note: "Crawl home",
      },
      {
        type: "server_event",
        collectType: "crawler",
        path: "/pricing",
        userAgent: gptBot,
        actorType: "crawler",
        actorProvider: "openai",
        note: "Crawl pricing",
      },
      {
        type: "server_event",
        collectType: "crawler",
        path: "/docs",
        userAgent: gptBot,
        actorType: "crawler",
        actorProvider: "openai",
        note: "Crawl docs",
      },
    ],
    expected: {
      minPageviews: 3,
      notes: ["No JS execution; crawler_visit sessionization"],
    },
  },
  {
    id: "crawler-repeated",
    name: "Crawler: repeated requests",
    description: "ClaudeBot repeats homepage and hits a missing path.",
    mode: "crawler",
    initialPath: "/",
    actions: [
      {
        type: "server_event",
        collectType: "crawler",
        path: "/",
        userAgent: claudeBot,
        actorType: "crawler",
        actorProvider: "anthropic",
        note: "First home",
      },
      {
        type: "server_event",
        collectType: "crawler",
        path: "/",
        userAgent: claudeBot,
        actorType: "crawler",
        actorProvider: "anthropic",
        note: "Repeat home",
      },
      {
        type: "server_event",
        collectType: "crawler",
        path: "/missing",
        userAgent: claudeBot,
        actorType: "crawler",
        actorProvider: "anthropic",
        note: "Missing path",
      },
    ],
    expected: {
      minPageviews: 3,
      notes: ["Repeated crawler hits under Anthropic UA"],
    },
  },
  {
    id: "server-multi-event-task",
    name: "Server agent: multi-event task",
    description: "One task ID with several server-side events.",
    mode: "server",
    initialPath: "/jobs/run",
    actions: [
      {
        type: "server_event",
        collectType: "agent_identify",
        path: "/jobs/run",
        taskId: "task_playground",
        actorType: "agent",
        actorProvider: "openai",
        note: "Identify agent task",
      },
      {
        type: "server_event",
        collectType: "event",
        name: "step",
        path: "/jobs/run",
        taskId: "task_playground",
        actorType: "agent",
        actorProvider: "openai",
        note: "Step 1",
      },
      {
        type: "server_event",
        collectType: "event",
        name: "step",
        path: "/jobs/complete",
        taskId: "task_playground",
        actorType: "agent",
        actorProvider: "openai",
        note: "Step 2",
      },
      {
        type: "server_event",
        collectType: "event",
        name: "signup",
        path: "/jobs/complete",
        taskId: "task_playground",
        actorType: "agent",
        actorProvider: "openai",
        note: "Optional conversion",
      },
    ],
    expected: {
      minEvents: 3,
      hasJourney: true,
      notes: ["Shared task_id → server_task journey"],
    },
  },
  {
    id: "server-abandon-task",
    name: "Server agent: abandon task",
    description: "Agent starts a task then abandons after one step.",
    mode: "server",
    initialPath: "/jobs/abandon",
    actions: [
      {
        type: "server_event",
        collectType: "event",
        name: "step",
        path: "/jobs/abandon",
        taskId: "task_abandon",
        actorType: "agent",
        actorProvider: "anthropic",
        note: "Start",
      },
      { type: "abandon", note: "Stop without completion event" },
    ],
    expected: {
      minEvents: 1,
      notes: ["Incomplete server_task remains visible"],
    },
  },
]

export function scenarioById(id: string) {
  return scenarios.find((row) => row.id === id)
}

export function scenariosForMode(mode: ScenarioDefinition["mode"]) {
  return scenarios.filter((row) => row.mode === mode)
}
