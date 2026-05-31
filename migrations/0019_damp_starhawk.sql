CREATE TABLE `eternals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`obtained` integer DEFAULT 0 NOT NULL,
	`uncap_stage` integer DEFAULT 0 NOT NULL,
	`domain_weapon` integer DEFAULT 0 NOT NULL,
	`domain_weapon_flb` integer DEFAULT 0 NOT NULL,
	`transcendence_stage` integer DEFAULT 0 NOT NULL,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `eternals_name_unique` ON `eternals` (`name`);--> statement-breakpoint
CREATE TABLE `evokers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`obtained` integer DEFAULT 0 NOT NULL,
	`uncap_stage` integer DEFAULT 0 NOT NULL,
	`domain_summon` integer DEFAULT 0 NOT NULL,
	`providence_key_stage` integer DEFAULT 0 NOT NULL,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `evokers_name_unique` ON `evokers` (`name`);
--> statement-breakpoint
INSERT INTO `eternals` (`name`) VALUES
  ('Seox'), ('Tweyen'), ('Niyon'), ('Anre'), ('Eahta'), ('Feower'),
  ('Fif'), ('Seofon'), ('Threo'), ('Uno'), ('Chat Noir'), ('Mahira');
--> statement-breakpoint
INSERT INTO `evokers` (`name`) VALUES
  ('Caim'), ('Nier'), ('Fraux'), ('Lobelia'), ('Geisenborger'),
  ('Alanaan'), ('Anthuria (Evoker)'), ('Haaselia'), ('Ilsa (Evoker)'), ('Mugen');