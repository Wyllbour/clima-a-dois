CREATE TABLE `cd_couples` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_deleted_accounts` (
	`user_id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_entries` (
	`owner_key` text NOT NULL,
	`date` text NOT NULL,
	`payload` text,
	`updated_at` text NOT NULL,
	`author_id` text NOT NULL,
	PRIMARY KEY(`owner_key`, `date`)
);
--> statement-breakpoint
CREATE TABLE `cd_invites` (
	`code_hash` text PRIMARY KEY NOT NULL,
	`couple_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`couple_id`) REFERENCES `cd_couples`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `cd_legacy_claims` (
	`legacy_owner` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_members` (
	`user_id` text PRIMARY KEY NOT NULL,
	`couple_id` text NOT NULL,
	`slot` text NOT NULL,
	FOREIGN KEY (`couple_id`) REFERENCES `cd_couples`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cd_members_couple_slot` ON `cd_members` (`couple_id`,`slot`);--> statement-breakpoint
CREATE TABLE `cd_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`hits` integer NOT NULL,
	`expires_at` integer NOT NULL
);
