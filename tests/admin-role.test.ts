import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import {
  assertRoleReadback,
  noAdminOverrideConfirmation,
  parseUserId,
  productionConfirmation,
  readUserSql,
  redactUserId,
  roleMutationSql,
  type AdminRoleRow
} from '../scripts/admin-role-core';

const ADMIN_A = '00000000-0000-4000-8000-00000000000a';
const ADMIN_B = '00000000-0000-4000-8000-00000000000b';

function createDb() {
  const db = new Database(':memory:');
  db.run("CREATE TABLE users (id TEXT PRIMARY KEY, role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')), updated_at INTEGER NOT NULL DEFAULT 0)");
  return db;
}

function row(db: Database, id: string) {
  return db.query(readUserSql(id)).get() as AdminRoleRow | undefined;
}

describe('administrator role operator safety', () => {
  test('accepts canonical user UUIDs and rejects credentials or ambiguous identifiers', () => {
    expect(parseUserId(ADMIN_A)).toBe(ADMIN_A);
    expect(() => parseUserId('12345678901234567890')).toThrow(/Recovery tokens/);
    expect(() => parseUserId('user_spike_001')).toThrow(/canonical UUID/);
    expect(redactUserId(ADMIN_A)).toBe('00000000…000a');
  });

  test('builds distinct production and no-admin confirmations', () => {
    expect(productionConfirmation('grant')).toBe('GRANT admin IN production/gbf-account-db');
    expect(noAdminOverrideConfirmation(ADMIN_A)).toBe('ALLOW NO ADMIN 00000000…000a');
  });

  test('grants a role and verifies readback', () => {
    const db = createDb();
    db.run(`INSERT INTO users (id) VALUES ('${ADMIN_A}')`);
    db.run(roleMutationSql('grant', ADMIN_A));
    expect(assertRoleReadback('grant', row(db, ADMIN_A))).toMatchObject({ role: 'admin', admin_count: 1 });
    db.close();
  });

  test('normal revocation atomically preserves one administrator under competing revocations', () => {
    const sql = roleMutationSql('revoke', ADMIN_A);
    expect(sql).toContain('EXISTS (SELECT 1 FROM users AS other_admin');
    expect(sql).toContain('other_admin.id <> users.id');

    const db = createDb();
    db.run(`INSERT INTO users (id, role) VALUES ('${ADMIN_A}', 'admin'), ('${ADMIN_B}', 'admin')`);

    db.run(roleMutationSql('revoke', ADMIN_A));
    expect(row(db, ADMIN_A)?.role).toBe('user');
    db.run(roleMutationSql('revoke', ADMIN_B));
    expect(row(db, ADMIN_B)).toMatchObject({ role: 'admin', admin_count: 1 });
    expect(() => assertRoleReadback('revoke', row(db, ADMIN_B))).toThrow(/final administrator/);
    db.close();
  });

  test('the explicit override is the only mutation path that can remove the final administrator', () => {
    const db = createDb();
    db.run(`INSERT INTO users (id, role) VALUES ('${ADMIN_A}', 'admin')`);
    db.run(roleMutationSql('revoke', ADMIN_A));
    expect(row(db, ADMIN_A)?.role).toBe('admin');
    db.run(roleMutationSql('revoke', ADMIN_A, true));
    expect(assertRoleReadback('revoke', row(db, ADMIN_A), true)).toMatchObject({ role: 'user', admin_count: 0 });
    db.close();
  });

  test('fails closed for missing users and mismatched readback', () => {
    expect(() => assertRoleReadback('grant', undefined)).toThrow(/does not exist/);
    expect(() => assertRoleReadback('grant', { id: ADMIN_A, role: 'user', admin_count: 0 })).toThrow(/did not confirm/);
  });
});
