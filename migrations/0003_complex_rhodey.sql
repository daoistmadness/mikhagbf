CREATE TABLE `summon_copies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`summon_id` integer NOT NULL,
	`stars` integer DEFAULT 0 NOT NULL CHECK (stars BETWEEN 0 AND 5),
	`quantity` integer DEFAULT 1 NOT NULL CHECK (quantity > 0),
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`summon_id`) REFERENCES `summons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `summon_copies_summon_id_stars_unique` ON `summon_copies` (`summon_id`,`stars`);--> statement-breakpoint
ALTER TABLE `summons` DROP COLUMN `stars`;--> statement-breakpoint
ALTER TABLE `summons` DROP COLUMN `notes`;--> statement-breakpoint
ALTER TABLE `summons` DROP COLUMN `is_owned`;