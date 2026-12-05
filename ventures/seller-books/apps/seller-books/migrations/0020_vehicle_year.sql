CREATE TABLE `vehicle_year` (
	`org_id` text NOT NULL,
	`year` integer NOT NULL,
	`placed_in_service` text,
	`odometer_start_tenths` integer,
	`odometer_end_tenths` integer,
	`total_miles_tenths` integer,
	`commute_miles_tenths` integer,
	`off_duty_personal_use` integer,
	`another_vehicle` integer,
	`evidence` integer,
	`evidence_written` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_year_org_year_idx` ON `vehicle_year` (`org_id`,`year`);