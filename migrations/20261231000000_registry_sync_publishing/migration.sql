CREATE TABLE `registry_sync_heads` (
	`registry_type` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`content_checksum` text,
	`publication_id` text,
	`target_origin` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT "registry_sync_heads_type_valid" CHECK("registry_type" IN ('characters', 'weapons', 'summons'))
);
--> statement-breakpoint
CREATE TABLE `registry_sync_receipts` (
	`registry_type` text NOT NULL,
	`publication_id` text NOT NULL,
	`revision` integer NOT NULL,
	`content_checksum` text NOT NULL,
	`record_count` integer NOT NULL,
	`schema_version` integer NOT NULL,
	`target_origin` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`registry_type`, `publication_id`),
	CONSTRAINT "registry_sync_receipts_type_valid" CHECK("registry_type" IN ('characters', 'weapons', 'summons'))
);
--> statement-breakpoint
CREATE INDEX `registry_sync_receipts_registry_revision_idx` ON `registry_sync_receipts` (`registry_type`,`revision`);
--> statement-breakpoint
CREATE TRIGGER `registry_sync_receipts_guard`
BEFORE INSERT ON `registry_sync_receipts`
WHEN NOT EXISTS (
	SELECT 1 FROM `registry_sync_heads` h
	WHERE h.registry_type = NEW.registry_type
		AND h.revision = NEW.revision
		AND h.content_checksum = NEW.content_checksum
		AND h.publication_id = NEW.publication_id
)
BEGIN
	SELECT RAISE(ABORT, 'registry_sync_guard_failed');
END;
