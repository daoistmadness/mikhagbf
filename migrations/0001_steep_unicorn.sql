CREATE UNIQUE INDEX `characters_name_unique` ON `characters` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `grid_summons_grid_id_slot_type_slot_index_unique` ON `grid_summons` (`grid_id`,`slot_type`,`slot_index`);--> statement-breakpoint
CREATE UNIQUE INDEX `grid_weapons_grid_id_slot_type_slot_index_unique` ON `grid_weapons` (`grid_id`,`slot_type`,`slot_index`);--> statement-breakpoint
CREATE UNIQUE INDEX `grids_element_unique` ON `grids` (`element`);--> statement-breakpoint
CREATE UNIQUE INDEX `summons_name_unique` ON `summons` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `weapons_name_unique` ON `weapons` (`name`);