CREATE TABLE `suspect_part` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`ref` text NOT NULL,
	`aware_on` text NOT NULL,
	`item` text NOT NULL,
	`supplier` text DEFAULT '' NOT NULL,
	`po_ref` text DEFAULT '' NOT NULL,
	`lot` text DEFAULT '' NOT NULL,
	`quantity` text DEFAULT '' NOT NULL,
	`electronic` integer DEFAULT false NOT NULL,
	`how_found` text DEFAULT 'receiving' NOT NULL,
	`why` text NOT NULL,
	`quarantine` text DEFAULT '' NOT NULL,
	`notified_on` text,
	`gidep_on` text,
	`no_gidep_reason` text DEFAULT '' NOT NULL,
	`instructions` text DEFAULT '' NOT NULL,
	`authentic` text DEFAULT 'pending' NOT NULL,
	`disposition` text,
	`closed_on` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `suspect_part_org_aware_idx` ON `suspect_part` (`org_id`,`aware_on`);--> statement-breakpoint
CREATE UNIQUE INDEX `suspect_part_org_ref_idx` ON `suspect_part` (`org_id`,`ref`);