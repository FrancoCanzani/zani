import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .default(false)
    .notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
})

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)]
)

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp_ms",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp_ms",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)]
)

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
)

export const workspace = sqliteTable("workspace", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  plan: text("plan").notNull().default("free"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
})

export const workspaceMember = sqliteTable(
  "workspace_member",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("workspace_member_workspace_user_idx").on(
      table.workspaceId,
      table.userId
    ),
    index("workspace_member_userId_idx").on(table.userId),
  ]
)

export const workspaceInvite = sqliteTable(
  "workspace_invite",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: integer("expires_at").notNull(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("workspace_invite_workspace_email_idx").on(
      table.workspaceId,
      table.email
    ),
    index("workspace_invite_email_idx").on(table.email),
  ]
)

export const site = sqliteTable(
  "site",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    domain: text("domain").notNull(),
    writeKeyHash: text("write_key_hash").notNull().unique(),
    serverKeyHash: text("server_key_hash").unique(),
    createdAt: integer("created_at").notNull(),
    revokedAt: integer("revoked_at"),
  },
  (table) => [index("site_workspaceId_idx").on(table.workspaceId)]
)

export const event = sqliteTable(
  "event",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    timestamp: integer("timestamp").notNull(),
    name: text("name").notNull(),
    visitorId: text("visitor_id").notNull(),
    sessionId: text("session_id").notNull(),
    journeyId: text("journey_id").notNull().default(""),
    sessionKind: text("session_kind").notNull().default("browser_human"),
    taskId: text("task_id").notNull().default(""),
    path: text("path").notNull(),
    referrerHost: text("referrer_host").notNull().default(""),
    referrerPath: text("referrer_path").notNull().default(""),
    country: text("country").notNull().default(""),
    city: text("city").notNull().default(""),
    browser: text("browser").notNull().default(""),
    device: text("device").notNull().default(""),
    os: text("os").notNull().default(""),
    screen: text("screen").notNull().default(""),
    actorType: text("actor_type").notNull().default("human"),
    actorProvider: text("actor_provider").notNull().default(""),
    actorVerified: integer("actor_verified").notNull().default(0),
    ingestChannel: text("ingest_channel").notNull().default("browser"),
    simulationId: text("simulation_id").notNull().default(""),
    utmSource: text("utm_source").notNull().default(""),
    utmMedium: text("utm_medium").notNull().default(""),
    utmCampaign: text("utm_campaign").notNull().default(""),
    utmContent: text("utm_content").notNull().default(""),
    utmTerm: text("utm_term").notNull().default(""),
  },
  (table) => [
    index("event_site_timestamp_idx").on(table.siteId, table.timestamp),
    index("event_site_session_timestamp_idx").on(
      table.siteId,
      table.sessionId,
      table.timestamp
    ),
    index("event_site_journey_idx").on(table.siteId, table.journeyId),
    index("event_site_task_idx").on(table.siteId, table.taskId),
    index("event_site_actor_timestamp_idx").on(
      table.siteId,
      table.actorType,
      table.timestamp
    ),
    index("event_site_provider_timestamp_idx").on(
      table.siteId,
      table.actorProvider,
      table.timestamp
    ),
    index("event_site_name_timestamp_idx").on(
      table.siteId,
      table.name,
      table.timestamp
    ),
    index("event_site_simulation_timestamp_idx").on(
      table.siteId,
      table.simulationId,
      table.timestamp
    ),
  ]
)

export const analyticsSession = sqliteTable(
  "analytics_session",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    visitorId: text("visitor_id").notNull(),
    journeyId: text("journey_id").notNull().default(""),
    sessionKind: text("session_kind").notNull().default("browser_human"),
    actorType: text("actor_type").notNull().default("human"),
    actorProvider: text("actor_provider").notNull().default(""),
    actorVerified: integer("actor_verified").notNull().default(0),
    ingestChannel: text("ingest_channel").notNull().default("browser"),
    taskId: text("task_id").notNull().default(""),
    simulationId: text("simulation_id").notNull().default(""),
    startedAt: integer("started_at").notNull(),
    endedAt: integer("ended_at").notNull(),
    eventCount: integer("event_count").notNull().default(0),
    pageviewCount: integer("pageview_count").notNull().default(0),
    entryPath: text("entry_path").notNull().default(""),
    exitPath: text("exit_path").notNull().default(""),
    landingPath: text("landing_path").notNull().default(""),
  },
  (table) => [
    index("analytics_session_site_started_idx").on(
      table.siteId,
      table.startedAt
    ),
    index("analytics_session_site_visitor_idx").on(
      table.siteId,
      table.visitorId
    ),
    index("analytics_session_site_journey_idx").on(
      table.siteId,
      table.journeyId
    ),
    index("analytics_session_site_actor_started_idx").on(
      table.siteId,
      table.actorType,
      table.startedAt
    ),
    index("analytics_session_site_simulation_started_idx").on(
      table.siteId,
      table.simulationId,
      table.startedAt
    ),
  ]
)

export const siteConversion = sqliteTable(
  "site_conversion",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("event"),
    eventName: text("event_name").notNull().default(""),
    pathPattern: text("path_pattern").notNull().default(""),
    label: text("label").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("site_conversion_site_kind_match_idx").on(
      table.siteId,
      table.kind,
      table.eventName,
      table.pathPattern
    ),
    index("site_conversion_site_created_idx").on(table.siteId, table.createdAt),
  ]
)

export const siteFunnel = sqliteTable(
  "site_funnel",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("site_funnel_site_name_idx").on(table.siteId, table.name),
    index("site_funnel_site_created_idx").on(table.siteId, table.createdAt),
  ]
)

export const siteFunnelStep = sqliteTable(
  "site_funnel_step",
  {
    id: text("id").primaryKey(),
    funnelId: text("funnel_id")
      .notNull()
      .references(() => siteFunnel.id, { onDelete: "cascade" }),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    conversionId: text("conversion_id")
      .notNull()
      .references(() => siteConversion.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (table) => [
    uniqueIndex("site_funnel_step_funnel_position_idx").on(
      table.funnelId,
      table.position
    ),
    index("site_funnel_step_conversion_idx").on(table.conversionId),
  ]
)

export const eventProp = sqliteTable(
  "event_prop",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    timestamp: integer("timestamp").notNull(),
    key: text("key").notNull(),
    value: text("value").notNull(),
  },
  (table) => [
    index("event_prop_eventId_idx").on(table.eventId),
    index("event_prop_site_timestamp_idx").on(table.siteId, table.timestamp),
    index("event_prop_site_key_idx").on(table.siteId, table.key),
  ]
)

export const visitor = sqliteTable(
  "visitor",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    anonymousId: text("anonymous_id").notNull(),
    userId: text("user_id").notNull().default(""),
    email: text("email").notNull().default(""),
    firstPath: text("first_path").notNull().default(""),
    firstReferrerHost: text("first_referrer_host").notNull().default(""),
    firstReferrerPath: text("first_referrer_path").notNull().default(""),
    firstUtmSource: text("first_utm_source").notNull().default(""),
    firstUtmMedium: text("first_utm_medium").notNull().default(""),
    firstUtmCampaign: text("first_utm_campaign").notNull().default(""),
    firstUtmContent: text("first_utm_content").notNull().default(""),
    firstUtmTerm: text("first_utm_term").notNull().default(""),
    firstSeenAt: integer("first_seen_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
    identifiedAt: integer("identified_at"),
  },
  (table) => [
    uniqueIndex("visitor_site_anonymous_idx").on(
      table.siteId,
      table.anonymousId
    ),
    index("visitor_site_userId_idx").on(table.siteId, table.userId),
    index("visitor_site_email_idx").on(table.siteId, table.email),
  ]
)

export const sessionRecording = sqliteTable(
  "session_recording",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull(),
    visitorId: text("visitor_id").notNull().default(""),
    journeyId: text("journey_id").notNull().default(""),
    actorType: text("actor_type").notNull().default("human"),
    actorProvider: text("actor_provider").notNull().default(""),
    sessionKind: text("session_kind").notNull().default("browser_human"),
    simulationId: text("simulation_id").notNull().default(""),
    status: text("status").notNull().default("recording"),
    startedAt: integer("started_at").notNull(),
    endedAt: integer("ended_at"),
    durationMs: integer("duration_ms").notNull().default(0),
    chunkCount: integer("chunk_count").notNull().default(0),
    byteSize: integer("byte_size").notNull().default(0),
    entryPath: text("entry_path").notNull().default(""),
    retentionDays: integer("retention_days").notNull().default(30),
  },
  (table) => [
    index("session_recording_site_started_idx").on(
      table.siteId,
      table.startedAt
    ),
    index("session_recording_site_session_idx").on(
      table.siteId,
      table.sessionId
    ),
    index("session_recording_site_journey_idx").on(
      table.siteId,
      table.journeyId
    ),
    index("session_recording_site_simulation_idx").on(
      table.siteId,
      table.simulationId
    ),
    index("session_recording_site_status_idx").on(table.siteId, table.status),
  ]
)

export const sessionRecordingChunk = sqliteTable(
  "session_recording_chunk",
  {
    id: text("id").primaryKey(),
    recordingId: text("recording_id")
      .notNull()
      .references(() => sessionRecording.id, { onDelete: "cascade" }),
    siteId: text("site_id")
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    r2Key: text("r2_key").notNull(),
    byteSize: integer("byte_size").notNull(),
    eventCount: integer("event_count").notNull().default(0),
    startedAt: integer("started_at").notNull(),
    endedAt: integer("ended_at").notNull(),
  },
  (table) => [
    uniqueIndex("session_recording_chunk_recording_seq_idx").on(
      table.recordingId,
      table.seq
    ),
    index("session_recording_chunk_site_recording_idx").on(
      table.siteId,
      table.recordingId
    ),
  ]
)
