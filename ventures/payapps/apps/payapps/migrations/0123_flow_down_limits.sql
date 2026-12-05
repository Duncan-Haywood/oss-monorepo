ALTER TABLE `project_insurance_requirements` ADD `flows_down` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `sub_certificates` ADD `each_occurrence_cents` integer;--> statement-breakpoint
ALTER TABLE `sub_certificates` ADD `aggregate_cents` integer;--> statement-breakpoint
ALTER TABLE `sub_certificates` ADD `primary_noncontributory` integer DEFAULT false NOT NULL;