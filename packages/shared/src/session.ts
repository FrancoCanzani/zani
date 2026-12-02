export type AnonymousVisitorId = string

export type AnalyticsSessionId = string

export type JourneyId = string

export const sessionKinds = [
  "browser_human",
  "browser_agent",
  "crawler_visit",
  "server_task",
  "server_activity",
] as const

export type SessionKind = (typeof sessionKinds)[number]

export type SessionMetadata = {
  visitorId: AnonymousVisitorId
  sessionId: AnalyticsSessionId
  journeyId?: JourneyId
  sessionKind?: SessionKind
  anonymousId?: string
  taskId?: string
}

export type ClientIdentity = {
  userId?: string
  email?: string
}

export type JourneyEventRole =
  | "landing"
  | "navigation"
  | "conversion"
  | "exit"
  | "identify"
  | "other"
