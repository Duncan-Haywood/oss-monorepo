CREATE TABLE `supplier_receipt` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`po_ref` text DEFAULT '' NOT NULL,
	`item` text DEFAULT '' NOT NULL,
	`due_on` text,
	`received_on` text NOT NULL,
	`quantity` integer NOT NULL,
	`rejected_qty` integer DEFAULT 0 NOT NULL,
	`ncr_ref` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `supplier`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `supplier_receipt_org_received_idx` ON `supplier_receipt` (`org_id`,`received_on`);--> statement-breakpoint
CREATE INDEX `supplier_receipt_supplier_idx` ON `supplier_receipt` (`supplier_id`);