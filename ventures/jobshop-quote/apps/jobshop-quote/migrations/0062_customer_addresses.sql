CREATE TABLE `customer_addresses` (
	`org_id` text NOT NULL,
	`customer_key` text NOT NULL,
	`bill_to` text NOT NULL,
	`ship_to` text NOT NULL,
	`updated_by` text,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`org_id`, `customer_key`),
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
