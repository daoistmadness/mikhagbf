CREATE TABLE `character_ownership` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`character_id` integer NOT NULL,
	`is_owned` integer DEFAULT false NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `character_ownership_user_id_character_id_unique` ON `character_ownership` (`user_id`,`character_id`);--> statement-breakpoint
ALTER TABLE `characters` DROP COLUMN `notes`;--> statement-breakpoint
ALTER TABLE `characters` DROP COLUMN `is_owned`;