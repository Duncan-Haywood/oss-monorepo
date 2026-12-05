CREATE TABLE `estimate_takeoff_plans` (
	`estimate_id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`file_name` text NOT NULL,
	`plan` text NOT NULL,
	`saved_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`estimate_id`) REFERENCES `estimates`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`saved_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `estimate_takeoff_plans_org_idx` ON `estimate_takeoff_plans` (`org_id`);