CREATE TABLE `cd_blocks` (
	`user_id` text NOT NULL,
	`target` text NOT NULL,
	PRIMARY KEY(`user_id`, `target`)
);
--> statement-breakpoint
CREATE INDEX `blocks_target` ON `cd_blocks` (`target`);--> statement-breakpoint
CREATE TABLE `cd_couple_approvals` (
	`request_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`request_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `cd_couple_friends` (
	`id` text PRIMARY KEY NOT NULL,
	`pair_a` text NOT NULL,
	`pair_b` text NOT NULL,
	`members` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `couple_friend_pair` ON `cd_couple_friends` (`pair_a`,`pair_b`);--> statement-breakpoint
CREATE TABLE `cd_couple_social` (
	`couple_id` text PRIMARY KEY NOT NULL,
	`photo` text DEFAULT '' NOT NULL,
	`proposal` text DEFAULT '' NOT NULL,
	`proposer` text DEFAULT '' NOT NULL,
	`revision` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_friends` (
	`low` text NOT NULL,
	`high` text NOT NULL,
	`requester` text NOT NULL,
	`status` text NOT NULL,
	`source` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`low`, `high`)
);
--> statement-breakpoint
CREATE INDEX `friends_high` ON `cd_friends` (`high`,`status`);--> statement-breakpoint
CREATE TABLE `cd_notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`actor` text,
	`kind` text NOT NULL,
	`message` text NOT NULL,
	`read` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `notifications_user` ON `cd_notifications` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `cd_referrals` (
	`invitee` text PRIMARY KEY NOT NULL,
	`inviter` text NOT NULL,
	`email_hash` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `referral_email` ON `cd_referrals` (`email_hash`);--> statement-breakpoint
CREATE INDEX `referral_inviter` ON `cd_referrals` (`inviter`,`created_at`);--> statement-breakpoint
CREATE TABLE `cd_referral_pending` (
	`email_hash` text PRIMARY KEY NOT NULL,
	`invitee` text NOT NULL,
	`inviter` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pending_invitee` ON `cd_referral_pending` (`invitee`);--> statement-breakpoint
CREATE TABLE `cd_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`user_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `comments_post` ON `cd_comments` (`post_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `cd_likes` (
	`post_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`post_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `cd_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `posts_time` ON `cd_posts` (`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `cd_social` (
	`user_id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`code` text NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`photo` text DEFAULT '' NOT NULL,
	`visibility` text DEFAULT 'friends' NOT NULL,
	`show_couple` integer DEFAULT 0 NOT NULL,
	`email_hash` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_username` ON `cd_social` (`username`);--> statement-breakpoint
CREATE UNIQUE INDEX `social_code` ON `cd_social` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `social_email` ON `cd_social` (`email_hash`);--> statement-breakpoint
CREATE TABLE `cd_xp` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`amount` integer NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `xp_user` ON `cd_xp` (`user_id`,`created_at`);