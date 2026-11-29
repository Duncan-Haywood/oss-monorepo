CREATE TABLE `nonconforming_report` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`ref` text NOT NULL,
	`found_on` text NOT NULL,
	`source` text NOT NULL,
	`part_number` text DEFAULT '' NOT NULL,
	`part_rev` text DEFAULT '' NOT NULL,
	`job_ref` text DEFAULT '' NOT NULL,
	`customer` text DEFAULT '' NOT NULL,
	`supplier` text DEFAULT '' NOT NULL,
	`quantity` integer NOT NULL,
	`description` text NOT NULL,
	`containment` text DEFAULT '' NOT NULL,
	`disposition` text,
	`disposition_by` text DEFAULT '' NOT NULL,
	`disposition_on` text,
	`customer_approval` text DEFAULT '' NOT NULL,
	`disposition_notes` text DEFAULT '' NOT NULL,
	`reinspected_on` text,
	`reinspected_by` text DEFAULT '' NOT NULL,
	`closed_on` text,
	`corrective_action_ref` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `nonconforming_report_org_ref_uq` ON `nonconforming_report` (`org_id`,`ref`);--> statement-breakpoint
CREATE INDEX `nonconforming_report_org_found_idx` ON `nonconforming_report` (`org_id`,`found_on`);