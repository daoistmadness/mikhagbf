CREATE TABLE `account_profile` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`rank` integer,
	`default_mc_class` text,
	`master_level` integer,
	`hard_mode_unlocked` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`updated_at` integer
);
