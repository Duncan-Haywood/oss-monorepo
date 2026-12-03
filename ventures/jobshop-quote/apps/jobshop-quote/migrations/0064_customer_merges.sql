CREATE TABLE `customer_merges` (
	`org_id` text NOT NULL,
	`from_key` text NOT NULL,
	`into_key` text NOT NULL,
	`merged_by` text,
	`merged_at` integer NOT NULL,
	PRIMARY KEY(`org_id`, `from_key`),
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`merged_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
