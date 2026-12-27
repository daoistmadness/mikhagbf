CREATE TABLE IF NOT EXISTS `setup_guides` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`element` text NOT NULL,
	`content_type` text NOT NULL,
	`difficulty` text NOT NULL,
	`team_type` text NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`published` integer DEFAULT 0 NOT NULL,
	`published_at` text,
	`sections` text DEFAULT '[]' NOT NULL,
	`setup_payload` text,
	`related_gbf_slugs` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `setup_guides_slug_unique` ON `setup_guides` (`slug`);
