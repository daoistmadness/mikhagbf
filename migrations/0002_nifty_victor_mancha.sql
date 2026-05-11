CREATE TABLE `weapon_copies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`weapon_id` integer NOT NULL,
	`stars` integer DEFAULT 0 NOT NULL CHECK (stars BETWEEN 0 AND 6),
	`awakening_type` text DEFAULT 'None' NOT NULL,
	`awakening_level` integer DEFAULT 0 NOT NULL CHECK (awakening_level BETWEEN 0 AND 9),
	`quantity` integer DEFAULT 1 NOT NULL CHECK (quantity > 0),
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`weapon_id`) REFERENCES `weapons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weapon_copies_weapon_id_stars_unique` ON `weapon_copies` (`weapon_id`,`stars`);--> statement-breakpoint
ALTER TABLE `weapons` DROP COLUMN `stars`;--> statement-breakpoint
ALTER TABLE `weapons` DROP COLUMN `awakening_type`;--> statement-breakpoint
ALTER TABLE `weapons` DROP COLUMN `awakening_level`;--> statement-breakpoint
ALTER TABLE `weapons` DROP COLUMN `quantity`;--> statement-breakpoint
ALTER TABLE `weapons` DROP COLUMN `notes`;