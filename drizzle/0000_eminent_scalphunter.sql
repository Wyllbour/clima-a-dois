CREATE TABLE `entries` (
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`payload` text,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `date`)
);
