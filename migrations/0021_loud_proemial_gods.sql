ALTER TABLE `grid_summons` ADD `summon_copy_id` integer REFERENCES summon_copies(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `grid_weapons` ADD `weapon_copy_id` integer REFERENCES weapon_copies(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `grid_weapons` ADD `key_skill_2` text;--> statement-breakpoint
ALTER TABLE `grid_weapons` ADD `key_skill_3` text;--> statement-breakpoint
ALTER TABLE `team_characters` ADD `slot_role` text DEFAULT 'Standard' NOT NULL;
