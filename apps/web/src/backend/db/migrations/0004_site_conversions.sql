CREATE TABLE `site_conversion` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`event_name` text NOT NULL,
	`label` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);--> statement-breakpoint
CREATE UNIQUE INDEX `site_conversion_site_event_idx` ON `site_conversion` (`site_id`,`event_name`);--> statement-breakpoint
CREATE INDEX `site_conversion_site_created_idx` ON `site_conversion` (`site_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `event_site_name_timestamp_idx` ON `event` (`site_id`,`name`,`timestamp`);
