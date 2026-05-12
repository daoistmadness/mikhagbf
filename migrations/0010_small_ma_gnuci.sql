CREATE TABLE `recurring_task_customizations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`template_id` integer NOT NULL,
	`is_enabled` integer DEFAULT true NOT NULL,
	`custom_priority` text,
	`custom_notes` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `recurring_task_templates`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recurring_task_customizations_template_id_unique` ON `recurring_task_customizations` (`template_id`);--> statement-breakpoint
CREATE TABLE `recurring_task_statuses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`template_id` integer NOT NULL,
	`period_key` text NOT NULL,
	`is_completed` integer DEFAULT false NOT NULL,
	`completed_at` integer,
	`notes` text,
	`skipped` integer DEFAULT false NOT NULL,
	`skip_reason` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `recurring_task_templates`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recurring_task_statuses_template_id_period_key_unique` ON `recurring_task_statuses` (`template_id`,`period_key`);--> statement-breakpoint
CREATE TABLE `recurring_task_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`frequency` text NOT NULL,
	`category` text NOT NULL,
	`priority` text NOT NULL,
	`min_rank` integer,
	`source_url` text,
	`is_default` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recurring_task_templates_slug_unique` ON `recurring_task_templates` (`slug`);