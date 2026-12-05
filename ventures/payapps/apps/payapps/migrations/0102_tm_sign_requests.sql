CREATE TABLE `tm_sign_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`project_id` text NOT NULL,
	`ticket_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`signer_name` text NOT NULL,
	`signer_email` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`facts_key` text NOT NULL,
	`expires_at` integer NOT NULL,
	`signed_at` integer,
	`email_sent` integer DEFAULT false NOT NULL,
	`sent_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ticket_id`) REFERENCES `tm_tickets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sent_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tm_sign_requests_token_uq` ON `tm_sign_requests` (`token_hash`);--> statement-breakpoint
CREATE INDEX `tm_sign_requests_ticket_idx` ON `tm_sign_requests` (`org_id`,`ticket_id`);--> statement-breakpoint
ALTER TABLE `tm_tickets` ADD `signed_remote_email` text;--> statement-breakpoint
ALTER TABLE `tm_tickets` ADD `signed_remote_at` integer;