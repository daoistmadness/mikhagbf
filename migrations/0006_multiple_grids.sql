DROP INDEX IF EXISTS `grids_element_unique`;
--> statement-breakpoint
ALTER TABLE `grids` ADD `category` text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE `teams`
SET `grid_id` = (
	SELECT `grids`.`id`
	FROM `grids`
	WHERE `grids`.`element` = `teams`.`element`
	ORDER BY `grids`.`id` DESC
	LIMIT 1
)
WHERE `grid_id` IS NULL
	AND EXISTS (
		SELECT 1
		FROM `grids`
		WHERE `grids`.`element` = `teams`.`element`
	);
