CREATE TABLE `sub_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`vendor` text NOT NULL,
	`email` text,
	`kind` text NOT NULL,
	`label` text,
	`jurisdiction` text,
	`number` text,
	`effective_on` text,
	`expires_on` text,
	`notes` text,
	`archived` integer DEFAULT false NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `sub_documents_org_idx` ON `sub_documents` (`org_id`,`vendor`);