CREATE TABLE `suspect_reminder_sent` (
	`org_id` text NOT NULL,
	`suspect_id` text NOT NULL,
	`report_by` text NOT NULL,
	`stage` integer NOT NULL,
	`sent_at` integer NOT NULL,
	PRIMARY KEY(`suspect_id`, `report_by`, `stage`),
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`suspect_id`) REFERENCES `suspect_part`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `member_notifications` ADD `suspect_reminders` integer DEFAULT true NOT NULL;