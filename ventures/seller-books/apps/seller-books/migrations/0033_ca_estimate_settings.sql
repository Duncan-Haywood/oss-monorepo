CREATE TABLE `ca_estimate_settings` (
	`org_id` text NOT NULL,
	`year` integer NOT NULL,
	`resident` integer NOT NULL,
	`ca_agi_cents` integer,
	`itemized_cents` integer,
	`dependents` integer NOT NULL,
	`extra_personal` integer NOT NULL,
	`prior_year_tax_cents` integer,
	`prior_year_agi_cents` integer,
	`withholding_cents` integer NOT NULL,
	`paid_q1_cents` integer NOT NULL,
	`paid_q2_cents` integer NOT NULL,
	`paid_q3_cents` integer NOT NULL,
	`paid_q4_cents` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ca_estimate_settings_org_year_idx` ON `ca_estimate_settings` (`org_id`,`year`);