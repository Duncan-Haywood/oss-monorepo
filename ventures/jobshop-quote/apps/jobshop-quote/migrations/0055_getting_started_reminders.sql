CREATE TABLE `onboarding_emails` (
	`org_id` text NOT NULL,
	`kind` text NOT NULL,
	`sent_on` text NOT NULL,
	PRIMARY KEY(`org_id`, `kind`),
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `member_notifications` ADD `getting_started` integer DEFAULT true NOT NULL;