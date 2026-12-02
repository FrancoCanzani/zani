ALTER TABLE `event` ADD `simulation_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `event_site_simulation_timestamp_idx` ON `event` (`site_id`,`simulation_id`,`timestamp`);--> statement-breakpoint
ALTER TABLE `analytics_session` ADD `simulation_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `analytics_session_site_simulation_started_idx` ON `analytics_session` (`site_id`,`simulation_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `site_simulation` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`mode` text NOT NULL,
	`scenario_id` text NOT NULL,
	`runs` integer DEFAULT 1 NOT NULL,
	`speed_ms` integer DEFAULT 250 NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`current_action` text DEFAULT '' NOT NULL,
	`pages_visited` text DEFAULT '[]' NOT NULL,
	`events_generated` integer DEFAULT 0 NOT NULL,
	`errors_json` text DEFAULT '[]' NOT NULL,
	`result_json` text DEFAULT '' NOT NULL,
	`runner_token_hash` text,
	`started_at` integer,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);--> statement-breakpoint
CREATE INDEX `site_simulation_site_created_idx` ON `site_simulation` (`site_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `site_simulation_site_status_idx` ON `site_simulation` (`site_id`,`status`);
