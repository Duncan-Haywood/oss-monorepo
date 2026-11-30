ALTER TABLE `inventory_item` ADD `materials_cents` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `inventory_item` ADD `other_costs_cents` integer DEFAULT 0 NOT NULL;