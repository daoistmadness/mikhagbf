---
name: backup-export
description: >
  Read for backup, restore, export, or public-share work. Use it when
  editing `backup-service.ts`, `export-service.ts`, `/api/backup/*`,
  `/api/export/roster`, public export settings, or `/share/[slug]`
  JSON behavior.
---

## Stack / Context
- Backup service: scoped D1 row export and destructive restore
- Export service: AI-ready roster serializers and scope builders
- Public share: `/share/[slug]` HTML and `/share/[slug]/json` raw export

## Patterns

### Backup Payload
Rule: Backups are user-scoped and include typed metadata plus table counts.
```ts
meta: { backup_type, schema_version: 9, user_id, generated_at, source, table_order }
summary: { total_rows, table_counts }
tables: { ...userScopedRows }
```

### Export Builders
Rule: Use the existing scoped builders instead of hand-rolling export shapes.
```ts
buildRosterExport(db, userId, includeUnowned, includeCharacterDetails);
buildElementPackageExport(db, userId, element, includeUnowned, includeCharacterDetails);
```

## Pitfalls

- NEVER change `BACKUP_SCHEMA_VERSION` casually because restore accepts only current and supported compatibility versions (current is `9`).
- NEVER include shared registry tables in user backups because `characters`, `weapons`, and `summons` are excluded from `BACKUP_TABLES`.
- NEVER treat public-share JSON as a separate contract because `/share/[slug]/json` reuses `buildRosterExport`.

## Constraints

- [ ] Backup type is `mikhagbf_user_backup`
- [ ] Restore requires matching `meta.user_id`, exact table names, exact columns, and destructive confirmation
- [ ] Use authenticated session `user.id` for backup and export routes
- [ ] Public export settings return `{ enabled, slug, url }`
- [ ] Public share JSON is rate-limited and returns `404` for missing or disabled slugs

## Examples (optional)

```ts
const backup = await buildDatabaseBackup(env, user.id);
const exportPayload = await buildRosterExport(db, user.id);
```

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-06-04 -->
<!-- Applies to: mikhagbf -->
