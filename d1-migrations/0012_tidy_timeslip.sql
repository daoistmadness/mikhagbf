DROP TABLE IF EXISTS `routine_tasks`;
--> statement-breakpoint
ALTER TABLE `users` ADD `role` text DEFAULT 'user' NOT NULL CHECK (`role` IN ('user', 'admin'));
