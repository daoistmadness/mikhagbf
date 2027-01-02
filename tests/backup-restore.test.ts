import { describe, expect, test } from 'bun:test';
import {
  BACKUP_SCHEMA_VERSION,
  BACKUP_TABLES,
  BACKUP_TYPE,
  RESTORE_CONFIRMATION,
  restoreDatabaseBackup,
  type BackupPayload
} from '../app/lib/services/backup';

const USER_ID = 'backup-audit-user';

function emptyBackup(): BackupPayload {
  const tables = Object.fromEntries(BACKUP_TABLES.map((table) => [table.name, []])) as unknown as BackupPayload['tables'];
  const table_counts = Object.fromEntries(BACKUP_TABLES.map((table) => [table.name, 0])) as BackupPayload['summary']['table_counts'];
  return {
    meta: {
      backup_type: BACKUP_TYPE,
      schema_version: BACKUP_SCHEMA_VERSION,
      user_id: USER_ID,
      generated_at: '2026-08-09T00:00:00.000Z',
      source: 'cloudflare-d1',
      table_order: BACKUP_TABLES.map((table) => table.name)
    },
    summary: { total_rows: 0, table_counts },
    tables
  };
}

function fakeD1() {
  const batches: unknown[][] = [];
  const db = {
    prepare(sql: string) {
      const statement = {
        sql,
        bind(...args: unknown[]) {
          void args;
          return statement;
        }
      };
      return statement;
    },
    async batch(statements: unknown[]) {
      batches.push(statements);
      return statements.map(() => ({ success: true }));
    }
  };
  return { env: { DB: db as any }, batches };
}

describe('backup restore safety', () => {
  test('requires the exact confirmation and destructive opt-in before touching D1', async () => {
    const { env, batches } = fakeD1();
    const result = await restoreDatabaseBackup(env, USER_ID, {
      confirmation: 'RESTORE',
      allow_destructive_restore: true,
      backup: emptyBackup()
    });

    expect(result.status).toBe(400);
    expect(batches).toHaveLength(0);
  });

  test('rejects a backup belonging to another user before batching deletes', async () => {
    const { env, batches } = fakeD1();
    const backup = emptyBackup();
    backup.meta.user_id = 'different-user';
    const result = await restoreDatabaseBackup(env, USER_ID, {
      confirmation: RESTORE_CONFIRMATION,
      allow_destructive_restore: true,
      backup
    });

    expect(result.status).toBe(400);
    expect(result.body.error).toContain('different user');
    expect(batches).toHaveLength(0);
  });

  test.each(['grid_weapons', 'grid_summons', 'team_characters'] as const)(
    'rejects %s rows without a parent in the snapshot before writing',
    async (tableName) => {
      const { env, batches } = fakeD1();
      const backup = emptyBackup();
      const invalidRelationshipRows = {
        grid_weapons: {
          id: 1, grid_id: 1, slot_type: 'basic', slot_index: 0, weapon_id: 1, weapon_copy_id: null,
          stars: 0, transcendence_level: 0, augmentation: null, key_skill_2: null, key_skill_3: null
        },
        grid_summons: {
          id: 1, grid_id: 1, slot_type: 'main', slot_index: 0, summon_id: 1, summon_copy_id: null, stars: 0, transcendence_level: 0
        },
        team_characters: { team_id: 1, character_id: 1, slot_index: 0, is_essential: 0, slot_role: 'Standard' }
      } as const;
      if (tableName === 'grid_weapons') backup.tables.grid_weapons.push(invalidRelationshipRows.grid_weapons);
      else if (tableName === 'grid_summons') backup.tables.grid_summons.push(invalidRelationshipRows.grid_summons);
      else backup.tables.team_characters.push(invalidRelationshipRows.team_characters);
      const result = await restoreDatabaseBackup(env, USER_ID, {
        confirmation: RESTORE_CONFIRMATION,
        allow_destructive_restore: true,
        backup
      });
      expect(result.status).toBe(400);
      expect(result.body.error).toContain('relationships outside');
      expect(batches).toHaveLength(0);
    }
  );

  test('validates and executes a scoped empty restore as one D1 batch', async () => {
    const { env, batches } = fakeD1();
    const result = await restoreDatabaseBackup(env, USER_ID, {
      confirmation: RESTORE_CONFIRMATION,
      allow_destructive_restore: true,
      backup: emptyBackup()
    });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ success: true, total_rows: 0 });
    expect(batches).toHaveLength(1);
    expect(batches[0].length).toBeGreaterThan(0);
  });
});
