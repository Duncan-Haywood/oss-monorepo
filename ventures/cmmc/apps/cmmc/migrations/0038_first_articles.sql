CREATE TABLE `first_article` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`ref` text NOT NULL,
	`part_number` text NOT NULL,
	`part_name` text DEFAULT '' NOT NULL,
	`revision` text NOT NULL,
	`serial` text DEFAULT '' NOT NULL,
	`customer` text DEFAULT '' NOT NULL,
	`job_ref` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'full' NOT NULL,
	`reason` text DEFAULT 'new_part' NOT NULL,
	`based_on` text DEFAULT '' NOT NULL,
	`started_on` text NOT NULL,
	`completed_on` text,
	`characteristics` integer,
	`rejected_count` integer DEFAULT 0 NOT NULL,
	`result` text DEFAULT 'open' NOT NULL,
	`ncr_ref` text DEFAULT '' NOT NULL,
	`approval` text DEFAULT 'not_required' NOT NULL,
	`approved_on` text,
	`inspector` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `first_article_org_part_idx` ON `first_article` (`org_id`,`part_number`,`revision`);--> statement-breakpoint
CREATE UNIQUE INDEX `first_article_org_ref_idx` ON `first_article` (`org_id`,`ref`);