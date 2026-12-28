PRAGMA foreign_keys = OFF;
--> statement-breakpoint

DROP TABLE IF EXISTS `team_characters`;
--> statement-breakpoint
DROP TABLE IF EXISTS `grid_weapons`;
--> statement-breakpoint
DROP TABLE IF EXISTS `grid_summons`;
--> statement-breakpoint
DROP TABLE IF EXISTS `teams`;
--> statement-breakpoint
DROP TABLE IF EXISTS `weapon_copies`;
--> statement-breakpoint
DROP TABLE IF EXISTS `summon_copies`;
--> statement-breakpoint
DROP TABLE IF EXISTS `recurring_task_customizations`;
--> statement-breakpoint
DROP TABLE IF EXISTS `recurring_task_statuses`;
--> statement-breakpoint
DROP TABLE IF EXISTS `grids`;
--> statement-breakpoint

CREATE TABLE `grids` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`element` text NOT NULL,
	`category` text DEFAULT '' NOT NULL,
	`highlander_enabled` integer DEFAULT false NOT NULL,
	`highlander_reason` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint

CREATE TABLE `weapon_copies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`weapon_id` integer NOT NULL,
	`stars` integer DEFAULT 0 NOT NULL,
	`awakening_type` text DEFAULT 'None' NOT NULL,
	`awakening_level` integer DEFAULT 0 NOT NULL,
	`transcendence_level` integer DEFAULT 0 NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`weapon_id`) REFERENCES `weapons`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "weapon_copies_stars_range" CHECK ("stars" BETWEEN 0 AND 5),
	CONSTRAINT "weapon_copies_awakening_level_range" CHECK ("awakening_level" BETWEEN 0 AND 9),
	CONSTRAINT "weapon_copies_transcendence_level_range" CHECK ("transcendence_level" BETWEEN 0 AND 5),
	CONSTRAINT "weapon_copies_quantity_min" CHECK ("quantity" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weapon_copies_user_id_weapon_id_stars_unique` ON `weapon_copies` (`user_id`,`weapon_id`,`stars`);
--> statement-breakpoint

CREATE TABLE `summon_copies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`summon_id` integer NOT NULL,
	`stars` integer DEFAULT 0 NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`transcendence_level` integer DEFAULT 0 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`summon_id`) REFERENCES `summons`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "summon_copies_stars_range" CHECK ("stars" BETWEEN 0 AND 5),
	CONSTRAINT "summon_copies_quantity_min" CHECK ("quantity" > 0),
	CONSTRAINT "summon_copies_transcendence_level_range" CHECK ("transcendence_level" BETWEEN 0 AND 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `summon_copies_user_id_summon_id_stars_unique` ON `summon_copies` (`user_id`,`summon_id`,`stars`);
--> statement-breakpoint

CREATE TABLE `teams` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`element` text NOT NULL,
	`type` text DEFAULT 'FA' NOT NULL,
	`mc_class` text DEFAULT '' NOT NULL,
	`mc_skills` text DEFAULT '[]' NOT NULL,
	`mc_notes` text DEFAULT '' NOT NULL,
	`mainhand_note` text DEFAULT '' NOT NULL,
	`grid_id` integer,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`grid_id`) REFERENCES `grids`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `teams_user_id_name_unique` ON `teams` (`user_id`,`name`);
--> statement-breakpoint

CREATE TABLE `team_characters` (
	`team_id` integer NOT NULL,
	`character_id` integer NOT NULL,
	`slot_index` integer NOT NULL,
	`is_essential` integer DEFAULT false NOT NULL,
	`slot_role` text DEFAULT 'Standard' NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "team_characters_slot_index_range" CHECK ("slot_index" BETWEEN 0 AND 4)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `team_characters_team_id_slot_index_unique` ON `team_characters` (`team_id`,`slot_index`);
--> statement-breakpoint
CREATE UNIQUE INDEX `team_characters_team_id_character_id_unique` ON `team_characters` (`team_id`,`character_id`);
--> statement-breakpoint

CREATE TABLE `grid_weapons` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`grid_id` integer NOT NULL,
	`slot_type` text NOT NULL,
	`slot_index` integer NOT NULL,
	`weapon_id` integer NOT NULL,
	`weapon_copy_id` integer,
	`stars` integer DEFAULT 0 NOT NULL,
	`transcendence_level` integer DEFAULT 0 NOT NULL,
	`augmentation` text,
	`key_skill_2` text,
	`key_skill_3` text,
	FOREIGN KEY (`grid_id`) REFERENCES `grids`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`weapon_id`) REFERENCES `weapons`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`weapon_copy_id`) REFERENCES `weapon_copies`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "grid_weapons_slot_index_by_type" CHECK(
    ("slot_type" = 'mainhand' AND "slot_index" = 0) OR
    ("slot_type" = 'basic' AND "slot_index" BETWEEN 0 AND 8) OR
    ("slot_type" = 'extra' AND "slot_index" BETWEEN 0 AND 2)
  ),
	CONSTRAINT "grid_weapons_transcendence_level_range" CHECK ("transcendence_level" BETWEEN 0 AND 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `grid_weapons_grid_id_slot_type_slot_index_unique` ON `grid_weapons` (`grid_id`,`slot_type`,`slot_index`);
--> statement-breakpoint

CREATE TABLE `grid_summons` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`grid_id` integer NOT NULL,
	`slot_type` text NOT NULL,
	`slot_index` integer NOT NULL,
	`summon_id` integer NOT NULL,
	`summon_copy_id` integer,
	`stars` integer DEFAULT 0 NOT NULL,
	`transcendence_level` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`grid_id`) REFERENCES `grids`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`summon_id`) REFERENCES `summons`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`summon_copy_id`) REFERENCES `summon_copies`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "grid_summons_slot_index_by_type" CHECK(
    ("slot_type" = 'main' AND "slot_index" = 0) OR
    ("slot_type" = 'friend' AND "slot_index" = 0) OR
    ("slot_type" = 'sub' AND "slot_index" BETWEEN 0 AND 3) OR
    ("slot_type" = 'sub_aura' AND "slot_index" BETWEEN 0 AND 1)
  ),
	CONSTRAINT "grid_summons_transcendence_level_range" CHECK ("transcendence_level" BETWEEN 0 AND 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `grid_summons_grid_id_slot_type_slot_index_unique` ON `grid_summons` (`grid_id`,`slot_type`,`slot_index`);
--> statement-breakpoint

CREATE TABLE `recurring_task_customizations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`template_id` integer NOT NULL,
	`is_enabled` integer DEFAULT true NOT NULL,
	`custom_priority` text,
	`custom_notes` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`template_id`) REFERENCES `recurring_task_templates`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recurring_task_customizations_user_id_template_id_unique` ON `recurring_task_customizations` (`user_id`,`template_id`);
--> statement-breakpoint

CREATE TABLE `recurring_task_statuses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`template_id` integer NOT NULL,
	`period_key` text NOT NULL,
	`is_completed` integer DEFAULT false NOT NULL,
	`completed_at` integer,
	`notes` text,
	`skipped` integer DEFAULT false NOT NULL,
	`skip_reason` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`template_id`) REFERENCES `recurring_task_templates`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recurring_task_statuses_user_id_template_id_period_key_unique` ON `recurring_task_statuses` (`user_id`,`template_id`,`period_key`);
--> statement-breakpoint
CREATE INDEX `recurring_task_statuses_user_id_period_key_template_id_idx` ON `recurring_task_statuses` (`user_id`,`period_key`,`template_id`);
--> statement-breakpoint

PRAGMA foreign_keys = ON;
