ALTER TABLE `finishing_ops` ADD `is_sample` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `machines` ADD `is_sample` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `materials` ADD `is_sample` integer DEFAULT false NOT NULL;