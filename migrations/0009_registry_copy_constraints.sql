PRAGMA foreign_keys = OFF;
--> statement-breakpoint
CREATE TABLE `weapon_copies_reconcile` (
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
  `plus_marks` integer DEFAULT 0 NOT NULL,
  `ax_skills` text DEFAULT '' NOT NULL,
  `skill_level` integer DEFAULT 1 NOT NULL,
  `is_favorite` integer DEFAULT false NOT NULL,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`weapon_id`) REFERENCES `weapons`(`id`) ON UPDATE no action ON DELETE cascade,
  CONSTRAINT "weapon_copies_stars_range" CHECK ("stars" BETWEEN 0 AND 5),
  CONSTRAINT "weapon_copies_awakening_level_range" CHECK ("awakening_level" BETWEEN 0 AND 9),
  CONSTRAINT "weapon_copies_transcendence_level_range" CHECK ("transcendence_level" BETWEEN 0 AND 5),
  CONSTRAINT "weapon_copies_quantity_min" CHECK ("quantity" > 0),
  CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0),
  CONSTRAINT "weapon_copies_skill_level_min" CHECK ("skill_level" >= 1)
);
--> statement-breakpoint
INSERT INTO `weapon_copies_reconcile` (`id`, `user_id`, `weapon_id`, `stars`, `awakening_type`, `awakening_level`, `transcendence_level`, `quantity`, `notes`, `created_at`, `updated_at`, `plus_marks`, `ax_skills`, `skill_level`, `is_favorite`)
SELECT `id`, `user_id`, `weapon_id`, `stars`, `awakening_type`, `awakening_level`, `transcendence_level`, `quantity`, `notes`, `created_at`, `updated_at`, `plus_marks`, `ax_skills`, `skill_level`, `is_favorite`
FROM `weapon_copies`;
--> statement-breakpoint
DROP TABLE `weapon_copies`;
--> statement-breakpoint
ALTER TABLE `weapon_copies_reconcile` RENAME TO `weapon_copies`;
--> statement-breakpoint
CREATE UNIQUE INDEX `weapon_copies_user_id_weapon_id_stars_unique` ON `weapon_copies` (`user_id`, `weapon_id`, `stars`);
--> statement-breakpoint
CREATE TABLE `summon_copies_reconcile` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` text NOT NULL,
  `summon_id` integer NOT NULL,
  `stars` integer DEFAULT 0 NOT NULL,
  `quantity` integer DEFAULT 1 NOT NULL,
  `transcendence_level` integer DEFAULT 0 NOT NULL,
  `notes` text DEFAULT '' NOT NULL,
  `created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
  `plus_marks` integer DEFAULT 0 NOT NULL,
  `sub_aura_relevance` integer DEFAULT false NOT NULL,
  `is_favorite` integer DEFAULT false NOT NULL,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`summon_id`) REFERENCES `summons`(`id`) ON UPDATE no action ON DELETE cascade,
  CONSTRAINT "summon_copies_stars_range" CHECK ("stars" BETWEEN 0 AND 5),
  CONSTRAINT "summon_copies_quantity_min" CHECK ("quantity" > 0),
  CONSTRAINT "summon_copies_transcendence_level_range" CHECK ("transcendence_level" BETWEEN 0 AND 5),
  CONSTRAINT "summon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)
);
--> statement-breakpoint
INSERT INTO `summon_copies_reconcile` (`id`, `user_id`, `summon_id`, `stars`, `quantity`, `transcendence_level`, `notes`, `created_at`, `updated_at`, `plus_marks`, `sub_aura_relevance`, `is_favorite`)
SELECT `id`, `user_id`, `summon_id`, `stars`, `quantity`, `transcendence_level`, `notes`, `created_at`, `updated_at`, `plus_marks`, `sub_aura_relevance`, `is_favorite`
FROM `summon_copies`;
--> statement-breakpoint
DROP TABLE `summon_copies`;
--> statement-breakpoint
ALTER TABLE `summon_copies_reconcile` RENAME TO `summon_copies`;
--> statement-breakpoint
CREATE UNIQUE INDEX `summon_copies_user_id_summon_id_stars_unique` ON `summon_copies` (`user_id`, `summon_id`, `stars`);
--> statement-breakpoint
PRAGMA foreign_keys = ON;
