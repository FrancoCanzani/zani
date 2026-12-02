CREATE INDEX `event_site_actor_timestamp_idx` ON `event` (`site_id`,`actor_type`,`timestamp`);--> statement-breakpoint
CREATE INDEX `event_site_provider_timestamp_idx` ON `event` (`site_id`,`actor_provider`,`timestamp`);--> statement-breakpoint
CREATE INDEX `analytics_session_site_actor_started_idx` ON `analytics_session` (`site_id`,`actor_type`,`started_at`);
