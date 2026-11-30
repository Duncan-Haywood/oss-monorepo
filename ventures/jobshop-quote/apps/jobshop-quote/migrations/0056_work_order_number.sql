ALTER TABLE `quotes` ADD `work_order_number` text;--> statement-breakpoint
CREATE UNIQUE INDEX `quotes_org_work_order_uq` ON `quotes` (`org_id`,`work_order_number`);