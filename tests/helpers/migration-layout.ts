import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface MigrationEntry {
  directory: string;
  file: string;
  sqlPath: string;
  snapshotPath: string;
}

export function migrationEntries(migrationsDir: string): MigrationEntry[] {
  return readdirSync(migrationsDir)
    .filter((directory) => /^\d{14}_[a-z0-9_-]+$/.test(directory) && existsSync(join(migrationsDir, directory, 'migration.sql')))
    .sort()
    .map((directory, index) => ({
      directory,
      file: `${String(index).padStart(4, '0')}_${directory.replace(/^\d{14}_/, '')}.sql`,
      sqlPath: join(migrationsDir, directory, 'migration.sql'),
      snapshotPath: join(migrationsDir, directory, 'snapshot.json')
    }));
}

export function migrationEntry(migrationsDir: string, file: string): MigrationEntry {
  const entry = migrationEntries(migrationsDir).find((candidate) => candidate.file === file);
  if (!entry) throw new Error(`Unknown committed migration: ${file}`);
  return entry;
}

export function readMigrationSql(migrationsDir: string, file: string): string {
  return readFileSync(migrationEntry(migrationsDir, file).sqlPath, 'utf8');
}
