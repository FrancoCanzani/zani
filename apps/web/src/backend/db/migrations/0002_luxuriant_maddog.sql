PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_site_conversion` (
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
INSERT INTO `__new_site_conversion`("id", "site_id", "kind", "event_name", "path_pattern", "label", "created_at") SELECT "id", "site_id", "kind", "event_name", "path_pattern", "label", "created_at" FROM `site_conversion`;--> statement-breakpoint
DROP TABLE `site_conversion`;--> statement-breakpoint
ALTER TABLE `__new_site_conversion` RENAME TO `site_conversion`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `site_conversion_site_kind_match_idx` ON `site_conversion` (`site_id`,`kind`,`event_name`,`path_pattern`);--> statement-breakpoint
CREATE INDEX `site_conversion_site_created_idx` ON `site_conversion` (`site_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `analytics_session` ADD `actor_verified` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `event` ADD `actor_verified` integer DEFAULT 0 NOT NULL;