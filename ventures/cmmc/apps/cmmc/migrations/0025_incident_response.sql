CREATE TABLE `incident_response_plan` (
	`org_id` text PRIMARY KEY NOT NULL,
	`lead` text DEFAULT '' NOT NULL,
	`deputy` text DEFAULT '' NOT NULL,
	`dibnet_reporter` text DEFAULT '' NOT NULL,
	`certificate_holder` text DEFAULT '' NOT NULL,
	`certificate_expires` text,
	`internal_officials` text DEFAULT '' NOT NULL,
	`external_authorities` text DEFAULT '' NOT NULL,
	`contacts` text NOT NULL,
	`phases` text NOT NULL,
	`test_interval_months` integer DEFAULT 12 NOT NULL,
	`approved_on` text,
	`approved_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `incident_response_test` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`held_on` text NOT NULL,
	`kind` text NOT NULL,
	`scenario` text NOT NULL,
	`participants` text DEFAULT '' NOT NULL,
	`phases` text NOT NULL,
	`findings` text DEFAULT '' NOT NULL,
	`actions` text NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `incident_response_test_org_idx` ON `incident_response_test` (`org_id`,`held_on`);