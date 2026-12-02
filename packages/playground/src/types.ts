export const simulationModes = [
  "human",
  "browser_agent",
  "crawler",
  "server",
] as const

export type SimulationMode = (typeof simulationModes)[number]

export const simulationStatuses = [
  "queued",
  "running",
  "completed",
  "failed",
  "stopped",
] as const

export type SimulationStatus = (typeof simulationStatuses)[number]

export type ScenarioAction =
  | { type: "goto"; path: string; note?: string }
  | { type: "click"; selector: string; note?: string }
  | { type: "click_text"; text: string; note?: string }
  | { type: "wait"; ms: number; note?: string }
  | { type: "track"; name: string; path?: string; note?: string }
  | { type: "fill"; selector: string; value: string; note?: string }
  | { type: "submit"; selector: string; note?: string }
  | {
      type: "server_event"
      collectType: "page_view" | "event" | "agent_identify" | "crawler"
      name?: string
      path: string
      taskId?: string
      userAgent?: string
      actorType?: "agent" | "crawler" | "unknown"
      actorProvider?: string
      note?: string
    }
  | { type: "http_get"; path: string; userAgent: string; note?: string }
  | { type: "expect_status"; status: number; note?: string }
  | { type: "abandon"; note?: string }

export type ScenarioDefinition = {
  id: string
  name: string
  description: string
  mode: SimulationMode
  initialPath: string
  actions: ScenarioAction[]
  expected: {
    minEvents?: number
    minPageviews?: number
    hasJourney?: boolean
    conversionEvent?: string
    notes: string[]
  }
}
