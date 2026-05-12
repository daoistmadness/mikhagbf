CREATE TABLE `routine_tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`frequency` text NOT NULL,
	`priority` text NOT NULL,
	`category` text NOT NULL,
	`rank_requirement` integer,
	`related_element` text,
	`related_goal` text,
	`enabled` integer DEFAULT true NOT NULL,
	`completed_at` integer,
	`reset_rule` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'custom' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
