CREATE TABLE `cd_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`couple_id` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`couple_id`) REFERENCES `cd_couples`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `cd_messages_couple_time` ON `cd_messages` (`couple_id`,`created_at`);