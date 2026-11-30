CREATE TABLE `sample_opening` (
	`user_id` text PRIMARY KEY NOT NULL,
	`opened_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- Sample workspaces opened before this table existed: their owner and the organization's creation time.
INSERT OR IGNORE INTO `sample_opening` (`user_id`, `opened_at`)
SELECT `member`.`user_id`, min(`organization`.`created_at`)
FROM `organization` INNER JOIN `member` ON `member`.`organization_id` = `organization`.`id`
WHERE `organization`.`metadata` LIKE '%"sample":true%' AND `member`.`role` = 'owner'
GROUP BY `member`.`user_id`;
