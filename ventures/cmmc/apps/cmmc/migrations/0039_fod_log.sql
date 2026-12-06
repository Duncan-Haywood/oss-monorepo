CREATE TABLE `fod_check` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`ref` text NOT NULL,
	`on_date` text NOT NULL,
	`kind` text DEFAULT 'walk' NOT NULL,
	`area` text NOT NULL,
	`checked_by` text DEFAULT '' NOT NULL,
	`result` text DEFAULT 'clear' NOT NULL,
	`what` text DEFAULT '' NOT NULL,
	`part_ref` text DEFAULT '' NOT NULL,
	`product_affected` integer DEFAULT false NOT NULL,
	`action` text DEFAULT '' NOT NULL,
	`ncr_ref` text DEFAULT '' NOT NULL,
	`resolved_on` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `fod_check_org_on_idx` ON `fod_check` (`org_id`,`on_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `fod_check_org_ref_idx` ON `fod_check` (`org_id`,`ref`);