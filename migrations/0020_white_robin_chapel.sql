CREATE TABLE `proud_quests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`cleared` integer DEFAULT 0 NOT NULL,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `proud_quests_name_unique` ON `proud_quests` (`name`);--> statement-breakpoint
CREATE TABLE `sandbox_zones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`element` text,
	`unlocked` integer DEFAULT 0 NOT NULL,
	`boss_cleared` integer DEFAULT 0 NOT NULL,
	`host_materials_farmed` integer DEFAULT 0 NOT NULL,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sandbox_zones_name_unique` ON `sandbox_zones` (`name`);
--> statement-breakpoint
-- Seed: 6 Replicard Sandbox zones in elemental order (Fire → Dark).
-- Matches the Evoker creation material zones. Adjust names if GBF renames zones.
INSERT INTO `sandbox_zones` (`name`, `element`) VALUES
  ('Zone Mundus',       'Fire'),
  ('Zone Replicard',    'Water'),
  ('Zone Temptation',   'Earth'),
  ('Zone Prohibition',  'Wind'),
  ('Zone Defiance',     'Light'),
  ('Zone Corruption',   'Dark');
--> statement-breakpoint
-- Seed: 20 main-story islands with Proud difficulty free quests, in story order.
-- Adjust or extend this list to match your actual Proud clear tracking preference.
INSERT INTO `proud_quests` (`name`) VALUES
  ('Zinkenstill'),
  ('Auguste'),
  ('Valtz'),
  ('Amalthea'),
  ('Golonzo'),
  ('Dahara'),
  ('Kugrane'),
  ('Lumacie'),
  ('Mysteria'),
  ('Port Breeze'),
  ('Fremel Island'),
  ('Albion'),
  ('Tollvine'),
  ('Feendrache'),
  ('Lucius'),
  ('Nalhegrande'),
  ('Groz Island'),
  ('Eustrath'),
  ('Lagrimosa'),
  ('Koz');