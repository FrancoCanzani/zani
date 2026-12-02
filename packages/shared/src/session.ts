export type AnonymousVisitorId = string

export type AnalyticsSessionId = string

export type SessionMetadata = {
  visitorId: AnonymousVisitorId
  sessionId: AnalyticsSessionId
  anonymousId?: string
}

export type ClientIdentity = {
  userId?: string
  email?: string
}
