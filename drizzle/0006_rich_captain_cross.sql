CREATE TABLE `cd_couple_xp` (
	`id` text PRIMARY KEY NOT NULL,
	`couple_id` text NOT NULL,
	`amount` integer NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `couple_xp_time` ON `cd_couple_xp` (`couple_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `cd_activities` (
	`id` text PRIMARY KEY NOT NULL,
	`creator` text NOT NULL,
	`couple_id` text NOT NULL,
	`participants` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`category` text NOT NULL,
	`intensity` text NOT NULL,
	`visibility` text NOT NULL,
	`deadline` text,
	`status` text NOT NULL,
	`experience_id` text,
	`points` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `activity_couple_status` ON `cd_activities` (`couple_id`,`status`);--> statement-breakpoint
CREATE INDEX `activity_creator` ON `cd_activities` (`creator`,`created_at`);--> statement-breakpoint
CREATE TABLE `cd_game_admins` (
	`user_id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_activity_approvals` (
	`activity_id` text NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	PRIMARY KEY(`activity_id`, `user_id`, `kind`)
);
--> statement-breakpoint
CREATE TABLE `cd_game_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`action` text NOT NULL,
	`details` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_game_config` (
	`kind` text PRIMARY KEY NOT NULL,
	`individual` integer NOT NULL,
	`couple` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cd_daily` (
	`couple_id` text NOT NULL,
	`date` text NOT NULL,
	`activity_id` text NOT NULL,
	PRIMARY KEY(`couple_id`, `date`)
);
--> statement-breakpoint
CREATE TABLE `cd_experiences` (
	`id` text PRIMARY KEY NOT NULL,
	`couple_id` text,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`category` text NOT NULL,
	`difficulty` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `experience_couple` ON `cd_experiences` (`couple_id`);--> statement-breakpoint
CREATE TABLE `cd_experience_awards` (
	`couple_id` text NOT NULL,
	`experience_id` text NOT NULL,
	`activity_id` text NOT NULL,
	PRIMARY KEY(`couple_id`, `experience_id`)
);
--> statement-breakpoint
CREATE TABLE `cd_experience_marks` (
	`experience_id` text NOT NULL,
	`user_id` text NOT NULL,
	`favorite` integer DEFAULT 0 NOT NULL,
	`wish` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`experience_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `cd_game_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`adult_at` integer NOT NULL,
	`notifications` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
INSERT INTO cd_game_config(kind,individual,couple) VALUES ('partner',40,20),('experience',30,50),('joint',25,40),('friend',20,0),('friend-couple',20,20),('weekly',50,100);
--> statement-breakpoint
-- New installations must assign the first administrator through a separate, verified bootstrap.
--> statement-breakpoint
INSERT INTO cd_experiences(id,couple_id,title,description,category,difficulty) VALUES ('connection-talk',NULL,'Uma conversa só de vocês','Reservem um momento sem distrações para ouvir o que cada um deseja compartilhar. Qualquer pergunta pode ser pulada.','Conexão','Leve'),('connection-date',NULL,'Um encontro planejado a dois','Escolham juntos um passeio ou encontro confortável para ambos. Adaptem o plano às preferências de cada um.','Romântico','Leve'),('connection-dance',NULL,'Nossa música','Escolham uma música e curtam esse tempo juntos, respeitando o conforto e a vontade de cada um.','Diversão','Leve');

--> statement-breakpoint
CREATE UNIQUE INDEX weekly_active ON cd_activities(couple_id,experience_id) WHERE kind='weekly' AND status NOT IN('rejected','cancelled');
