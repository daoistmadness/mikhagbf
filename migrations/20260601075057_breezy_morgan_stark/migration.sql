ALTER TABLE `users` ADD `token_lookup` text;--> statement-breakpoint
CREATE UNIQUE INDEX `users_token_lookup_unique` ON `users` (`token_lookup`);