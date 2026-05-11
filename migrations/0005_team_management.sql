CREATE TABLE `teams` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`element` text NOT NULL,
	`type` text DEFAULT 'FA' NOT NULL,
	`mc_class` text DEFAULT '' NOT NULL,
	`mc_skills` text DEFAULT '[]' NOT NULL,
	`grid_id` integer,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`grid_id`) REFERENCES `grids`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `teams_name_unique` ON `teams` (`name`);
--> statement-breakpoint
CREATE TABLE `team_characters` (
	`team_id` integer NOT NULL,
	`character_id` integer NOT NULL,
	`slot_index` integer NOT NULL,
	`is_essential` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE restrict,
	CHECK (`slot_index` BETWEEN 0 AND 4)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `team_characters_team_id_slot_index_unique` ON `team_characters` (`team_id`,`slot_index`);
--> statement-breakpoint
CREATE UNIQUE INDEX `team_characters_team_id_character_id_unique` ON `team_characters` (`team_id`,`character_id`);
