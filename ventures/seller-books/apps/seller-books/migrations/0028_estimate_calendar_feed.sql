CREATE TABLE `estimate_calendar_feed` (
	`org_id` text NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_fetched_at` integer,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `estimate_calendar_feed_org_user_idx` ON `estimate_calendar_feed` (`org_id`,`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `estimate_calendar_feed_token_idx` ON `estimate_calendar_feed` (`token_hash`);