ALTER TABLE `job_cost_commitments` ADD `qbo_vendor_id` text;--> statement-breakpoint
CREATE INDEX `job_cost_commitments_qbo_vendor_idx` ON `job_cost_commitments` (`org_id`,`qbo_vendor_id`);--> statement-breakpoint
ALTER TABLE `job_cost_entries` ADD `qbo_vendor_id` text;--> statement-breakpoint
CREATE INDEX `job_cost_entries_qbo_vendor_idx` ON `job_cost_entries` (`org_id`,`qbo_vendor_id`);