ALTER TABLE `event` ADD `journey_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `event` ADD `session_kind` text DEFAULT 'browser_human' NOT NULL;--> statement-breakpoint
ALTER TABLE `event` ADD `task_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `event_site_session_timestamp_idx` ON `event` (`site_id`,`session_id`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_site_journey_idx` ON `event` (`site_id`,`journey_id`);--> statement-breakpoint
CREATE INDEX `event_site_task_idx` ON `event` (`site_id`,`task_id`);--> statement-breakpoint
CREATE TABLE `analytics_session` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`visitor_id` text NOT NULL,
	`journey_id` text DEFAULT '' NOT NULL,
	`session_kind` text DEFAULT 'browser_human' NOT NULL,
	`actor_type` text DEFAULT 'human' NOT NULL,
	`actor_provider` text DEFAULT '' NOT NULL,
	`ingest_channel` text DEFAULT 'browser' NOT NULL,
	`task_id` text DEFAULT '' NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer NOT NULL,
	`event_count` integer DEFAULT 0 NOT NULL,
	`pageview_count` integer DEFAULT 0 NOT NULL,
	`entry_path` text DEFAULT '' NOT NULL,
	`exit_path` text DEFAULT '' NOT NULL,
	`landing_path` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);--> statement-breakpoint
CREATE INDEX `analytics_session_site_started_idx` ON `analytics_session` (`site_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `analytics_session_site_visitor_idx` ON `analytics_session` (`site_id`,`visitor_id`);--> statement-breakpoint
CREATE INDEX `analytics_session_site_journey_idx` ON `analytics_session` (`site_id`,`journey_id`);
