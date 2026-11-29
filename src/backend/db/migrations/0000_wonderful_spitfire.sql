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
CREATE TABLE `event` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`timestamp` integer NOT NULL,
	`name` text NOT NULL,
	`visitor_id` text NOT NULL,
	`session_id` text NOT NULL,
	`path` text NOT NULL,
	`referrer_host` text DEFAULT '' NOT NULL,
	`referrer_path` text DEFAULT '' NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`browser` text DEFAULT '' NOT NULL,
	`device` text DEFAULT '' NOT NULL,
	`os` text DEFAULT '' NOT NULL,
	`screen` text DEFAULT '' NOT NULL,
	`utm_source` text DEFAULT '' NOT NULL,
	`utm_medium` text DEFAULT '' NOT NULL,
	`utm_campaign` text DEFAULT '' NOT NULL,
	`utm_content` text DEFAULT '' NOT NULL,
	`utm_term` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `event_site_timestamp_idx` ON `event` (`site_id`,`timestamp`);--> statement-breakpoint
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
CREATE TABLE `mrr_snapshot` (
	`site_id` text NOT NULL,
	`source_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`subscription_id` text NOT NULL,
	`at` integer NOT NULL,
	`mrr` integer NOT NULL,
	`currency` text NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mrr_snapshot_site_source_idx` ON `mrr_snapshot` (`site_id`,`source_id`);--> statement-breakpoint
CREATE INDEX `mrr_snapshot_site_customer_idx` ON `mrr_snapshot` (`site_id`,`customer_id`);--> statement-breakpoint
CREATE TABLE `revenue_movement` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`mrr_after` integer NOT NULL,
	`currency` text NOT NULL,
	`at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `revenue_movement_site_at_idx` ON `revenue_movement` (`site_id`,`at`);--> statement-breakpoint
CREATE INDEX `revenue_movement_site_customer_idx` ON `revenue_movement` (`site_id`,`customer_id`);--> statement-breakpoint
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
CREATE TABLE `site` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`name` text NOT NULL,
	`domain` text NOT NULL,
	`write_key_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_write_key_hash_unique` ON `site` (`write_key_hash`);--> statement-breakpoint
CREATE INDEX `site_workspaceId_idx` ON `site` (`workspace_id`);--> statement-breakpoint
CREATE TABLE `stripe_connection` (
	`site_id` text PRIMARY KEY NOT NULL,
	`api_key_cipher` text NOT NULL,
	`api_key_hint` text NOT NULL,
	`webhook_secret_cipher` text,
	`livemode` integer NOT NULL,
	`sync_phase` text DEFAULT 'customers' NOT NULL,
	`sync_cursor` text,
	`synced_at` integer,
	`sync_error` text,
	`last_webhook_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `stripe_customer` (
	`site_id` text NOT NULL,
	`id` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`email_hash` text,
	`name` text DEFAULT '' NOT NULL,
	`user_ref` text,
	`identity_id` text,
	`currency` text DEFAULT '' NOT NULL,
	`mrr` integer DEFAULT 0 NOT NULL,
	`first_paid_at` integer,
	`churned_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`identity_id`) REFERENCES `visitor_identity`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stripe_customer_site_id_idx` ON `stripe_customer` (`site_id`,`id`);--> statement-breakpoint
CREATE INDEX `stripe_customer_site_identity_idx` ON `stripe_customer` (`site_id`,`identity_id`);--> statement-breakpoint
CREATE INDEX `stripe_customer_site_email_idx` ON `stripe_customer` (`site_id`,`email_hash`);--> statement-breakpoint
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
CREATE TABLE `visitor_identity` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`user_ref` text NOT NULL,
	`email_hash` text,
	`signed_up_at` integer NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`device` text DEFAULT '' NOT NULL,
	`first_source` text NOT NULL,
	`first_medium` text DEFAULT '' NOT NULL,
	`first_campaign` text DEFAULT '' NOT NULL,
	`first_referrer` text DEFAULT '' NOT NULL,
	`first_landing` text DEFAULT '' NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_source` text NOT NULL,
	`last_medium` text DEFAULT '' NOT NULL,
	`last_campaign` text DEFAULT '' NOT NULL,
	`last_referrer` text DEFAULT '' NOT NULL,
	`last_landing` text DEFAULT '' NOT NULL,
	`last_seen_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `visitor_identity_site_user_idx` ON `visitor_identity` (`site_id`,`user_ref`);--> statement-breakpoint
CREATE INDEX `visitor_identity_site_email_idx` ON `visitor_identity` (`site_id`,`email_hash`);--> statement-breakpoint
CREATE INDEX `visitor_identity_site_signed_up_idx` ON `visitor_identity` (`site_id`,`signed_up_at`);--> statement-breakpoint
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