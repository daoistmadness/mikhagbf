ALTER TABLE `character_ownership` ADD `level` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `awakening_type` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `awakening_level` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `emp_notes` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `ring_earring_notes` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `role_tags` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `is_favorite` integer DEFAULT false NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_summon_copies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`summon_id` integer NOT NULL,
	`stars` integer DEFAULT 0 NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`transcendence_level` integer DEFAULT 0 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`plus_marks` integer DEFAULT 0 NOT NULL,
	`sub_aura_relevance` integer DEFAULT false NOT NULL,
	`is_favorite` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`summon_id`) REFERENCES `summons`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "summon_copies_stars_range" CHECK("__new_summon_copies"."stars" BETWEEN 0 AND 5),
	CONSTRAINT "summon_copies_quantity_min" CHECK("__new_summon_copies"."quantity" > 0),
	CONSTRAINT "summon_copies_transcendence_level_range" CHECK("__new_summon_copies"."transcendence_level" BETWEEN 0 AND 5),
	CONSTRAINT "summon_copies_plus_marks_min" CHECK("__new_summon_copies"."plus_marks" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_summon_copies`("id", "user_id", "summon_id", "stars", "quantity", "transcendence_level", "notes", "plus_marks", "sub_aura_relevance", "is_favorite", "created_at", "updated_at") SELECT "id", "user_id", "summon_id", "stars", "quantity", "transcendence_level", "notes", "plus_marks", "sub_aura_relevance", "is_favorite", "created_at", "updated_at" FROM `summon_copies`;--> statement-breakpoint
DROP TABLE `summon_copies`;--> statement-breakpoint
ALTER TABLE `__new_summon_copies` RENAME TO `summon_copies`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `summon_copies_user_id_summon_id_stars_unique` ON `summon_copies` (`user_id`,`summon_id`,`stars`);--> statement-breakpoint
CREATE TABLE `__new_weapon_copies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`weapon_id` integer NOT NULL,
	`stars` integer DEFAULT 0 NOT NULL,
	`awakening_type` text DEFAULT 'None' NOT NULL,
	`awakening_level` integer DEFAULT 0 NOT NULL,
	`transcendence_level` integer DEFAULT 0 NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`plus_marks` integer DEFAULT 0 NOT NULL,
	`ax_skills` text DEFAULT '' NOT NULL,
	`skill_level` integer DEFAULT 1 NOT NULL,
	`is_favorite` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`weapon_id`) REFERENCES `weapons`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "weapon_copies_stars_range" CHECK("__new_weapon_copies"."stars" BETWEEN 0 AND 5),
	CONSTRAINT "weapon_copies_awakening_level_range" CHECK("__new_weapon_copies"."awakening_level" BETWEEN 0 AND 9),
	CONSTRAINT "weapon_copies_transcendence_level_range" CHECK("__new_weapon_copies"."transcendence_level" BETWEEN 0 AND 5),
	CONSTRAINT "weapon_copies_quantity_min" CHECK("__new_weapon_copies"."quantity" > 0),
	CONSTRAINT "weapon_copies_plus_marks_min" CHECK("__new_weapon_copies"."plus_marks" >= 0),
	CONSTRAINT "weapon_copies_skill_level_min" CHECK("__new_weapon_copies"."skill_level" >= 1)
);
--> statement-breakpoint
INSERT INTO `__new_weapon_copies`("id", "user_id", "weapon_id", "stars", "awakening_type", "awakening_level", "transcendence_level", "quantity", "notes", "plus_marks", "ax_skills", "skill_level", "is_favorite", "created_at", "updated_at") SELECT "id", "user_id", "weapon_id", "stars", "awakening_type", "awakening_level", "transcendence_level", "quantity", "notes", "plus_marks", "ax_skills", "skill_level", "is_favorite", "created_at", "updated_at" FROM `weapon_copies`;--> statement-breakpoint
DROP TABLE `weapon_copies`;--> statement-breakpoint
ALTER TABLE `__new_weapon_copies` RENAME TO `weapon_copies`;--> statement-breakpoint
CREATE UNIQUE INDEX `weapon_copies_user_id_weapon_id_stars_unique` ON `weapon_copies` (`user_id`,`weapon_id`,`stars`);