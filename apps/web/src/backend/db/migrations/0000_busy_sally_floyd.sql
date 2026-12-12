CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `analytics_session` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`visitor_id` text NOT NULL,
	`journey_id` text DEFAULT '' NOT NULL,
	`session_kind` text DEFAULT 'browser_human' NOT NULL,
	`actor_type` text DEFAULT 'human' NOT NULL,
	`actor_provider` text DEFAULT '' NOT NULL,
	`actor_verified` integer DEFAULT 0 NOT NULL,
	`ingest_channel` text DEFAULT 'browser' NOT NULL,
	`task_id` text DEFAULT '' NOT NULL,
	`simulation_id` text DEFAULT '' NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer NOT NULL,
	`event_count` integer DEFAULT 0 NOT NULL,
	`pageview_count` integer DEFAULT 0 NOT NULL,
	`entry_path` text DEFAULT '' NOT NULL,
	`exit_path` text DEFAULT '' NOT NULL,
	`landing_path` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `analytics_session_site_started_idx` ON `analytics_session` (`site_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `analytics_session_site_visitor_idx` ON `analytics_session` (`site_id`,`visitor_id`);--> statement-breakpoint
CREATE INDEX `analytics_session_site_journey_idx` ON `analytics_session` (`site_id`,`journey_id`);--> statement-breakpoint
CREATE INDEX `analytics_session_site_actor_started_idx` ON `analytics_session` (`site_id`,`actor_type`,`started_at`);--> statement-breakpoint
CREATE INDEX `analytics_session_site_simulation_started_idx` ON `analytics_session` (`site_id`,`simulation_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `event` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`timestamp` integer NOT NULL,
	`name` text NOT NULL,
	`visitor_id` text NOT NULL,
	`session_id` text NOT NULL,
	`journey_id` text DEFAULT '' NOT NULL,
	`session_kind` text DEFAULT 'browser_human' NOT NULL,
	`task_id` text DEFAULT '' NOT NULL,
	`path` text NOT NULL,
	`referrer_host` text DEFAULT '' NOT NULL,
	`referrer_path` text DEFAULT '' NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`browser` text DEFAULT '' NOT NULL,
	`device` text DEFAULT '' NOT NULL,
	`os` text DEFAULT '' NOT NULL,
	`screen` text DEFAULT '' NOT NULL,
	`actor_type` text DEFAULT 'human' NOT NULL,
	`actor_provider` text DEFAULT '' NOT NULL,
	`actor_verified` integer DEFAULT 0 NOT NULL,
	`ingest_channel` text DEFAULT 'browser' NOT NULL,
	`simulation_id` text DEFAULT '' NOT NULL,
	`utm_source` text DEFAULT '' NOT NULL,
	`utm_medium` text DEFAULT '' NOT NULL,
	`utm_campaign` text DEFAULT '' NOT NULL,
	`utm_content` text DEFAULT '' NOT NULL,
	`utm_term` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `event_site_timestamp_idx` ON `event` (`site_id`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_site_session_timestamp_idx` ON `event` (`site_id`,`session_id`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_site_journey_idx` ON `event` (`site_id`,`journey_id`);--> statement-breakpoint
CREATE INDEX `event_site_task_idx` ON `event` (`site_id`,`task_id`);--> statement-breakpoint
CREATE INDEX `event_site_actor_timestamp_idx` ON `event` (`site_id`,`actor_type`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_site_provider_timestamp_idx` ON `event` (`site_id`,`actor_provider`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_site_name_timestamp_idx` ON `event` (`site_id`,`name`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_site_simulation_timestamp_idx` ON `event` (`site_id`,`simulation_id`,`timestamp`);--> statement-breakpoint
CREATE TABLE `event_prop` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`site_id` text NOT NULL,
	`timestamp` integer NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `event`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `event_prop_eventId_idx` ON `event_prop` (`event_id`);--> statement-breakpoint
CREATE INDEX `event_prop_site_timestamp_idx` ON `event_prop` (`site_id`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_prop_site_key_idx` ON `event_prop` (`site_id`,`key`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `session_recording` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`session_id` text NOT NULL,
	`visitor_id` text DEFAULT '' NOT NULL,
	`journey_id` text DEFAULT '' NOT NULL,
	`actor_type` text DEFAULT 'human' NOT NULL,
	`actor_provider` text DEFAULT '' NOT NULL,
	`session_kind` text DEFAULT 'browser_human' NOT NULL,
	`simulation_id` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'recording' NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`chunk_count` integer DEFAULT 0 NOT NULL,
	`byte_size` integer DEFAULT 0 NOT NULL,
	`entry_path` text DEFAULT '' NOT NULL,
	`retention_days` integer DEFAULT 30 NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `session_recording_site_started_idx` ON `session_recording` (`site_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `session_recording_site_session_idx` ON `session_recording` (`site_id`,`session_id`);--> statement-breakpoint
CREATE INDEX `session_recording_site_journey_idx` ON `session_recording` (`site_id`,`journey_id`);--> statement-breakpoint
CREATE INDEX `session_recording_site_simulation_idx` ON `session_recording` (`site_id`,`simulation_id`);--> statement-breakpoint
CREATE INDEX `session_recording_site_status_idx` ON `session_recording` (`site_id`,`status`);--> statement-breakpoint
CREATE TABLE `session_recording_chunk` (
	`id` text PRIMARY KEY NOT NULL,
	`recording_id` text NOT NULL,
	`site_id` text NOT NULL,
	`seq` integer NOT NULL,
	`r2_key` text NOT NULL,
	`byte_size` integer NOT NULL,
	`event_count` integer DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer NOT NULL,
	FOREIGN KEY (`recording_id`) REFERENCES `session_recording`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_recording_chunk_recording_seq_idx` ON `session_recording_chunk` (`recording_id`,`seq`);--> statement-breakpoint
CREATE INDEX `session_recording_chunk_site_recording_idx` ON `session_recording_chunk` (`site_id`,`recording_id`);--> statement-breakpoint
CREATE TABLE `site` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`domain` text NOT NULL,
	`write_key_hash` text NOT NULL,
	`server_key_hash` text,
	`created_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_write_key_hash_unique` ON `site` (`write_key_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `site_server_key_hash_unique` ON `site` (`server_key_hash`);--> statement-breakpoint
CREATE INDEX `site_workspaceId_idx` ON `site` (`workspace_id`);--> statement-breakpoint
CREATE TABLE `site_conversion` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`kind` text DEFAULT 'event' NOT NULL,
	`event_name` text DEFAULT '' NOT NULL,
	`path_pattern` text DEFAULT '' NOT NULL,
	`label` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_conversion_site_kind_match_idx` ON `site_conversion` (`site_id`,`kind`,`event_name`,`path_pattern`);--> statement-breakpoint
CREATE INDEX `site_conversion_site_created_idx` ON `site_conversion` (`site_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `site_funnel` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_funnel_site_name_idx` ON `site_funnel` (`site_id`,`name`);--> statement-breakpoint
CREATE INDEX `site_funnel_site_created_idx` ON `site_funnel` (`site_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `site_funnel_step` (
	`id` text PRIMARY KEY NOT NULL,
	`funnel_id` text NOT NULL,
	`site_id` text NOT NULL,
	`conversion_id` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`funnel_id`) REFERENCES `site_funnel`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`conversion_id`) REFERENCES `site_conversion`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_funnel_step_funnel_position_idx` ON `site_funnel_step` (`funnel_id`,`position`);--> statement-breakpoint
CREATE INDEX `site_funnel_step_conversion_idx` ON `site_funnel_step` (`conversion_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `visitor` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`anonymous_id` text NOT NULL,
	`user_id` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`first_path` text DEFAULT '' NOT NULL,
	`first_referrer_host` text DEFAULT '' NOT NULL,
	`first_referrer_path` text DEFAULT '' NOT NULL,
	`first_utm_source` text DEFAULT '' NOT NULL,
	`first_utm_medium` text DEFAULT '' NOT NULL,
	`first_utm_campaign` text DEFAULT '' NOT NULL,
	`first_utm_content` text DEFAULT '' NOT NULL,
	`first_utm_term` text DEFAULT '' NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`identified_at` integer,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `visitor_site_anonymous_idx` ON `visitor` (`site_id`,`anonymous_id`);--> statement-breakpoint
CREATE INDEX `visitor_site_userId_idx` ON `visitor` (`site_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `visitor_site_email_idx` ON `visitor` (`site_id`,`email`);--> statement-breakpoint
CREATE TABLE `workspace` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`plan` text DEFAULT 'free' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_slug_unique` ON `workspace` (`slug`);--> statement-breakpoint
CREATE TABLE `workspace_invite` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_by_user_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_invite_token_hash_unique` ON `workspace_invite` (`token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_invite_workspace_email_idx` ON `workspace_invite` (`workspace_id`,`email`);--> statement-breakpoint
CREATE INDEX `workspace_invite_email_idx` ON `workspace_invite` (`email`);--> statement-breakpoint
CREATE TABLE `workspace_member` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_member_workspace_user_idx` ON `workspace_member` (`workspace_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `workspace_member_userId_idx` ON `workspace_member` (`user_id`);