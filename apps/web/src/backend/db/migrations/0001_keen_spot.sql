ALTER TABLE `event` ADD `actor_type` text DEFAULT 'human' NOT NULL;--> statement-breakpoint
ALTER TABLE `event` ADD `actor_provider` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `event` ADD `ingest_channel` text DEFAULT 'browser' NOT NULL;--> statement-breakpoint
ALTER TABLE `site` ADD `server_key_hash` text;--> statement-breakpoint
CREATE UNIQUE INDEX `site_server_key_hash_unique` ON `site` (`server_key_hash`);