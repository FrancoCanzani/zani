CREATE TABLE `site_funnel` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_funnel_site_name_idx` ON `site_funnel` (`site_id`,`name`);
--> statement-breakpoint
CREATE INDEX `site_funnel_site_created_idx` ON `site_funnel` (`site_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `site_funnel_step` (
	`id` text PRIMARY KEY NOT NULL,
	`funnel_id` text NOT NULL,
	`site_id` text NOT NULL,
	`conversion_id` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`funnel_id`) REFERENCES `site_funnel`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`conversion_id`) REFERENCES `site_conversion`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_funnel_step_funnel_position_idx` ON `site_funnel_step` (`funnel_id`,`position`);
--> statement-breakpoint
CREATE INDEX `site_funnel_step_conversion_idx` ON `site_funnel_step` (`conversion_id`);
