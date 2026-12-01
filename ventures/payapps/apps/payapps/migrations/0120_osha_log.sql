CREATE TABLE `osha_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`project_id` text,
	`case_number` text NOT NULL,
	`employee_name` text NOT NULL,
	`job_title` text,
	`occurred_on` text NOT NULL,
	`location` text,
	`description` text NOT NULL,
	`outcome` text NOT NULL,
	`days_away` integer DEFAULT 0 NOT NULL,
	`days_restricted` integer DEFAULT 0 NOT NULL,
	`case_type` text NOT NULL,
	`privacy_reason` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `osha_cases_org_idx` ON `osha_cases` (`org_id`,`occurred_on`);--> statement-breakpoint
CREATE TABLE `osha_years` (
	`org_id` text NOT NULL,
	`year` integer NOT NULL,
	`establishment_name` text,
	`establishment_address` text,
	`naics` text,
	`peak_employees` integer,
	`average_employees` integer,
	`hours_worked` integer,
	`certified_by` text,
	`certified_title` text,
	`certified_on` text,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`org_id`, `year`),
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
