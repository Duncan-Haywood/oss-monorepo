CREATE TABLE `item_cost_addition` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`item_id` text NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `inventory_item`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `item_cost_addition_org_date_idx` ON `item_cost_addition` (`org_id`,`date`);--> statement-breakpoint
CREATE INDEX `item_cost_addition_item_idx` ON `item_cost_addition` (`item_id`);--> statement-breakpoint
ALTER TABLE `inventory_item` ADD `added_cost_cents` integer DEFAULT 0 NOT NULL;