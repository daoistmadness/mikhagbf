ALTER TABLE `character_ownership` ADD `level` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `awakening_type` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `awakening_level` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `emp_notes` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `ring_earring_notes` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `role_tags` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `character_ownership` ADD `is_favorite` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `summon_copies` ADD `plus_marks` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `summon_copies` ADD `sub_aura_relevance` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `summon_copies` ADD `is_favorite` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `weapon_copies` ADD `plus_marks` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `weapon_copies` ADD `ax_skills` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `weapon_copies` ADD `skill_level` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `weapon_copies` ADD `is_favorite` integer DEFAULT false NOT NULL;