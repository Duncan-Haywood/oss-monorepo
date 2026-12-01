CREATE TABLE `control_evidence_link` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`control_id` text NOT NULL,
	`evidence_id` text NOT NULL,
	`linked_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`evidence_id`) REFERENCES `evidence`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`linked_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `control_link_org_control_evidence_uq` ON `control_evidence_link` (`org_id`,`control_id`,`evidence_id`);--> statement-breakpoint
CREATE INDEX `control_link_org_evidence_idx` ON `control_evidence_link` (`org_id`,`evidence_id`);