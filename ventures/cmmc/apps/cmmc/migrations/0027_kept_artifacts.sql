CREATE TABLE `kept_artifact` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`control_id` text,
	`title` text NOT NULL,
	`file_name` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`kept_at` text DEFAULT '' NOT NULL,
	`recorded_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recorded_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `kept_artifact_org_control_idx` ON `kept_artifact` (`org_id`,`control_id`);