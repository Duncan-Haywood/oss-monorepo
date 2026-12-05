ALTER TABLE `org_profile` ADD `supplier_on_time_min` integer;--> statement-breakpoint
ALTER TABLE `org_profile` ADD `supplier_accepted_min` integer;--> statement-breakpoint
ALTER TABLE `org_profile` ADD `supplier_review_months` integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE `supplier` ADD `performance_reviewed_on` text;--> statement-breakpoint
ALTER TABLE `supplier` ADD `performance_review_note` text DEFAULT '' NOT NULL;