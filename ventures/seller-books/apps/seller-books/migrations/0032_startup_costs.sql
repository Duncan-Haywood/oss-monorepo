CREATE TABLE `startup_costs` (
	`org_id` text NOT NULL,
	`total_cents` integer NOT NULL,
	`began` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `startup_costs_org_idx` ON `startup_costs` (`org_id`);