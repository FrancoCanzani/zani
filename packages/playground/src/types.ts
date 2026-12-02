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

export const diagnosticStages = [
  "scenario_execution",
  "browser_navigation",
  "browser_interaction",
  "sdk_initialization",
  "event_collection",
  "authentication",
  "actor_classification",
  "sessionization",
  "aggregation",
] as const

export type DiagnosticStage = (typeof diagnosticStages)[number]

export const checkVerdicts = [
  "passed",
  "failed",
  "warning",
  "not_applicable",
] as const

export type CheckVerdict = (typeof checkVerdicts)[number]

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

export type ScenarioExpected = {
  minEvents?: number
  minPageviews?: number
  hasJourney?: boolean
  journeyCount?: number
  eventNames?: string[]
  actorType?: "human" | "agent" | "crawler" | "bot" | "unknown"
  actorProvider?: string
  conversionEvent?: string
  conversionRequired?: boolean
  notes: string[]
}

export type ScenarioDefinition = {
  id: string
  name: string
  description: string
  mode: SimulationMode
  initialPath: string
  actions: ScenarioAction[]
  expected: ScenarioExpected
}

export type SimulationDiagnostic = {
  stage: DiagnosticStage
  level: "error" | "warning" | "info"
  message: string
  at?: number
}

export type SimulationCheck = {
  name: string
  expected: string
  actual: string
  verdict: CheckVerdict
}
