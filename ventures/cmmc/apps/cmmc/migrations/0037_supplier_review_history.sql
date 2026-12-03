CREATE TABLE `supplier_review` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`reviewed_on` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `supplier`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `supplier_review_supplier_idx` ON `supplier_review` (`org_id`,`supplier_id`,`reviewed_on`);--> statement-breakpoint
-- Hand-written: the latest review each supplier already has becomes the first row of its history.
INSERT INTO `supplier_review` (`id`, `org_id`, `supplier_id`, `reviewed_on`, `note`, `created_by`, `created_at`)
SELECT 'srv_' || `id`, `org_id`, `id`, `performance_reviewed_on`, `performance_review_note`, NULL, `updated_at`
FROM `supplier` WHERE `performance_reviewed_on` IS NOT NULL;
