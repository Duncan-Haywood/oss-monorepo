CREATE TABLE `qbo_file_exports` (
	`quote_id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`format` text NOT NULL,
	`doc_number` text NOT NULL,
	`total_cents` integer NOT NULL,
	`source` text NOT NULL,
	`exported_by` text,
	`exported_at` integer NOT NULL,
	FOREIGN KEY (`quote_id`) REFERENCES `quotes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exported_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `qbo_file_exports_org_idx` ON `qbo_file_exports` (`org_id`);