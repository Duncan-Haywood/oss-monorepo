DROP INDEX `vehicle_year_org_year_idx`;--> statement-breakpoint
ALTER TABLE `vehicle_year` ADD `vehicle` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `vehicle_year` ADD `name` text;--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_year_org_year_vehicle_idx` ON `vehicle_year` (`org_id`,`year`,`vehicle`);--> statement-breakpoint
ALTER TABLE `mileage_trip` ADD `vehicle` integer DEFAULT 1 NOT NULL;