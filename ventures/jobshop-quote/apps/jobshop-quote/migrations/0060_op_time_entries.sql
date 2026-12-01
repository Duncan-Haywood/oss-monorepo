CREATE TABLE `op_time_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`quote_id` text NOT NULL,
	`line_id` text NOT NULL,
	`op` integer NOT NULL,
	`user_id` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`quote_id`) REFERENCES `quotes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `op_time_entries_quote_idx` ON `op_time_entries` (`org_id`,`quote_id`);--> statement-breakpoint
CREATE INDEX `op_time_entries_user_idx` ON `op_time_entries` (`org_id`,`user_id`,`ended_at`);