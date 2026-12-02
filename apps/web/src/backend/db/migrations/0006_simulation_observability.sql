ALTER TABLE `site_simulation` ADD `base_url` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `site_simulation` ADD `diagnostics_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `site_simulation` ADD `runner_claimed_at` integer;--> statement-breakpoint
ALTER TABLE `site_simulation` ADD `runner_expires_at` integer;
