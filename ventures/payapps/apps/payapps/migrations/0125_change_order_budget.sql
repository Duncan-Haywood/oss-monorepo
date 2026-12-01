ALTER TABLE `change_order_items` ADD `budget_cents` integer;--> statement-breakpoint
ALTER TABLE `change_order_items` ADD `budget_split` text;--> statement-breakpoint
ALTER TABLE `change_orders` ADD `budget_moved_cents` integer;