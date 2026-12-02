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
CREATE INDEX `session_recording_site_started_idx` ON `session_recording` (`site_id`,`started_at`);
--> statement-breakpoint
CREATE INDEX `session_recording_site_session_idx` ON `session_recording` (`site_id`,`session_id`);
--> statement-breakpoint
CREATE INDEX `session_recording_site_journey_idx` ON `session_recording` (`site_id`,`journey_id`);
--> statement-breakpoint
CREATE INDEX `session_recording_site_simulation_idx` ON `session_recording` (`site_id`,`simulation_id`);
--> statement-breakpoint
CREATE INDEX `session_recording_site_status_idx` ON `session_recording` (`site_id`,`status`);
--> statement-breakpoint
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
CREATE UNIQUE INDEX `session_recording_chunk_recording_seq_idx` ON `session_recording_chunk` (`recording_id`,`seq`);
--> statement-breakpoint
CREATE INDEX `session_recording_chunk_site_recording_idx` ON `session_recording_chunk` (`site_id`,`recording_id`);
