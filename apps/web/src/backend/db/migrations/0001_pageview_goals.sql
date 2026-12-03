ALTER TABLE `site_conversion` ADD `kind` text DEFAULT 'event' NOT NULL;--> statement-breakpoint
ALTER TABLE `site_conversion` ADD `path_pattern` text DEFAULT '' NOT NULL;--> statement-breakpoint
DROP INDEX `site_conversion_site_event_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `site_conversion_site_kind_match_idx` ON `site_conversion` (`site_id`,`kind`,`event_name`,`path_pattern`);
