import { describe, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import type { AppDb } from '../app/lib/auth';
import * as schema from '../app/db/schema';
import { executeAtomicBatch } from '../app/lib/db-batch';
import {
  canonicalizeRegistryRecords,
  computeRegistryPublicationId,
  computeRegistryContentChecksum,
  normalizeRegistryRows,
  type RegistryImportRow,
  type RegistryImportType
} from '../app/lib/registry-normalization';
import { createCharacter, updateCharacter } from '../app/lib/services/characters';
import { createSummon, createWeapon } from '../app/lib/services/inventory';
import {
  buildReceiptPruneStatement,
  readRegistryHead,
  readRegistryReceipt
} from '../app/lib/services/registry-revisions';
import { importRegistryRows, publishRegistrySnapshot, resolveRegistryTargetOrigin } from '../app/lib/services/sync';
import { REGISTRY_SYNC_SCHEMA_VERSION, registryPublicationSchema, syncImportSchemas, type RegistryPublication } from '../app/lib/validation/wiki-sync';
import { createD1BatchTestDb, createTestDb, seedUser } from './helpers/test-db';

const TARGET = 'https://app.example';

const characterRows = [
  { title: { name: 'Alexiel', element: 'Earth', series: 'Grand' } },
  { title: { name: 'Alexiel', element: 'Earth', series: 'Summer' } }
];
const weaponRows = [
  { title: { name: 'Ixaba', element: 'Fire', type: 'Katana', series: 'Primal' } },
  { title: { name: 'Joyeuse', element: 'Wind', type: 'Sword', series: 'Other' } }
];
const summonRows = [
  { title: { name: 'Tiamat Omega', element: 'Wind', series: 'Omega' } }
];

function asAppDb(db: ReturnType<typeof createTestDb>): AppDb {
  return db as unknown as AppDb;
}

async function publicationFor(
  type: RegistryImportType,
  rows: RegistryImportRow[],
  expectedRevision: number,
  overrides: Partial<{
    contentChecksum: string;
    recordCount: number;
    targetOrigin: string;
    registry: RegistryImportType;
    schemaVersion: number;
  }> = {}
) {
  const normalized = canonicalizeRegistryRecords(type, normalizeRegistryRows(type, rows, { now: 1 }));
  const checksum = await computeRegistryContentChecksum(type, normalized);
  const registry = overrides.registry ?? type;
  const schemaVersion = overrides.schemaVersion ?? REGISTRY_SYNC_SCHEMA_VERSION;
  const contentChecksum = overrides.contentChecksum ?? checksum;
  const targetOrigin = overrides.targetOrigin ?? TARGET;
  return {
    id: await computeRegistryPublicationId({ registry, schemaVersion, contentChecksum, targetOrigin, expectedRevision }),
    registry,
    schemaVersion,
    contentChecksum,
    recordCount: overrides.recordCount ?? normalized.length,
    expectedRevision,
    targetOrigin
  } as RegistryPublication;
}

function uniqueId(seed: string) {
  return `pub_${seed.padEnd(32, 'x').slice(0, 32)}`;
}

describe('verified registry publishing protocol', () => {
  test('commits atomically, records a receipt, and replays idempotently', async () => {
    const db = createTestDb();
    const publication = await publicationFor('characters', characterRows, 0);
    const committed = await publishRegistrySnapshot(asAppDb(db), 'characters', publication, characterRows, TARGET);

    expect(committed.success).toBe(true);
    expect(committed.status).toBe('COMMITTED');
    expect(committed.revision).toBe(1);
    expect(committed.contentChecksum).toBe(publication.contentChecksum);
    expect(committed.recordCount).toBe(2);
    expect(committed.receipt).toMatchObject({
      publicationId: publication.id,
      revision: 1,
      contentChecksum: publication.contentChecksum,
      recordCount: 2,
      schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
      targetOrigin: TARGET
    });

    const rows = await db.select().from(schema.characters);
    expect(rows.map((row) => row.name).sort()).toEqual(['Alexiel (Grand)', 'Alexiel (Summer)']);
    const head = await readRegistryHead(asAppDb(db), 'characters');
    expect(head).toMatchObject({
      registryType: 'characters',
      revision: 1,
      contentChecksum: publication.contentChecksum,
      publicationId: publication.id,
      targetOrigin: TARGET
    });
    const receipt = await readRegistryReceipt(asAppDb(db), 'characters', publication.id);
    expect(receipt).toMatchObject({ publicationId: publication.id, revision: 1 });

    const replayed = await publishRegistrySnapshot(asAppDb(db), 'characters', publication, characterRows, TARGET);
    expect(replayed.status).toBe('ALREADY_COMMITTED');
    expect(replayed.success).toBe(true);
    expect(replayed.revision).toBe(1);
    expect(replayed.publicationId).toBe(publication.id);
    expect(await db.select().from(schema.registrySyncReceipts)).toHaveLength(1);
  });

  test('rejects checksum, record count, target, registry, schema, and publication-id reuse violations without writing', async () => {
    const db = createTestDb();
    const normalized = canonicalizeRegistryRecords('characters', normalizeRegistryRows('characters', characterRows, { now: 1 }));
    const checksum = await computeRegistryContentChecksum('characters', normalized);

    const badChecksum = await publicationFor('characters', characterRows, 0, { contentChecksum: '0'.repeat(64) });
    const checksumResult = await publishRegistrySnapshot(asAppDb(db), 'characters', badChecksum, characterRows, TARGET);
    expect(checksumResult).toMatchObject({ success: false, status: 'INVALID', code: 'checksum_mismatch' });

    const badCount = await publicationFor('characters', characterRows, 0, { recordCount: 1 });
    const countResult = await publishRegistrySnapshot(asAppDb(db), 'characters', badCount, characterRows, TARGET);
    expect(countResult).toMatchObject({ success: false, status: 'INVALID', code: 'record_count_mismatch' });

    const badTarget = await publicationFor('characters', characterRows, 0, { targetOrigin: 'https://other.example' });
    const targetResult = await publishRegistrySnapshot(asAppDb(db), 'characters', badTarget, characterRows, TARGET);
    expect(targetResult).toMatchObject({ success: false, status: 'INVALID', code: 'target_mismatch' });

    const badRegistry = await publicationFor('characters', characterRows, 0, { registry: 'weapons' });
    const registryResult = await publishRegistrySnapshot(asAppDb(db), 'characters', badRegistry, characterRows, TARGET);
    expect(registryResult).toMatchObject({ success: false, status: 'INVALID', code: 'registry_mismatch' });

    const badSchema = await publicationFor('characters', characterRows, 0, { schemaVersion: 99 });
    const schemaResult = await publishRegistrySnapshot(asAppDb(db), 'characters', badSchema, characterRows, TARGET);
    expect(schemaResult).toMatchObject({ success: false, status: 'INVALID', code: 'unsupported_schema_version' });

    expect(await db.select().from(schema.registrySyncHeads)).toHaveLength(0);
    expect(await db.select().from(schema.registrySyncReceipts)).toHaveLength(0);
    expect(await db.select().from(schema.characters)).toHaveLength(0);

    const first = await publicationFor('characters', characterRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'characters', first, characterRows, TARGET)).status).toBe('COMMITTED');
    const changedRows = [{ title: { name: 'Alexiel', element: 'Water', series: 'Grand' } }];
    const reused = { ...(await publicationFor('characters', changedRows, 1)), id: first.id };
    const reusedResult = await publishRegistrySnapshot(asAppDb(db), 'characters', reused, changedRows, TARGET);
    expect(reusedResult).toMatchObject({ success: false, status: 'INVALID', code: 'publication_id_reused' });
    expect(checksum).not.toBe(reused.contentChecksum);
    const head = await readRegistryHead(asAppDb(db), 'characters');
    expect(head).toMatchObject({ revision: 1, contentChecksum: first.contentChecksum, publicationId: first.id });
  });

  test('returns CONFLICT for stale expected revisions and does not overwrite newer registry state', async () => {
    const db = createTestDb();
    const first = await publicationFor('weapons', weaponRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', first, weaponRows, TARGET)).status).toBe('COMMITTED');

    const newerRows = [{ title: { name: 'Newer Weapon', element: 'Water', type: 'Staff', series: 'Omega' } }];
    const stale = await publicationFor('weapons', newerRows, 0);
    const conflict = await publishRegistrySnapshot(asAppDb(db), 'weapons', stale, newerRows, TARGET);
    expect(conflict).toMatchObject({
      success: false,
      status: 'CONFLICT',
      code: 'revision_conflict',
      currentRevision: 1,
      currentChecksum: first.contentChecksum
    });
    const names = (await db.select().from(schema.weapons)).map((row) => row.name).sort();
    expect(names).toEqual(['Ixaba', 'Joyeuse']);
    expect(await readRegistryReceipt(asAppDb(db), 'weapons', stale.id)).toBeNull();
  });

  test('publishes the same content again at a newer revision after different content was accepted', async () => {
    const db = createTestDb();
    const firstRows = [{ title: { name: 'Returning Weapon', element: 'Fire', type: 'Sword', series: 'Omega' } }];
    const first = await publicationFor('weapons', firstRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', first, firstRows, TARGET)).status).toBe('COMMITTED');

    const middleRows = [{ title: { name: 'Intervening Weapon', element: 'Water', type: 'Staff', series: 'Primal' } }];
    const middle = await publicationFor('weapons', middleRows, 1);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', middle, middleRows, TARGET)).status).toBe('COMMITTED');

    const repeated = await publicationFor('weapons', firstRows, 2);
    expect(repeated.id).not.toBe(first.id);
    const result = await publishRegistrySnapshot(asAppDb(db), 'weapons', repeated, firstRows, TARGET);
    expect(result).toMatchObject({ status: 'COMMITTED', revision: 3, publicationId: repeated.id });
    expect(await readRegistryHead(asAppDb(db), 'weapons')).toMatchObject({ revision: 3, contentChecksum: repeated.contentChecksum });
    expect(await readRegistryReceipt(asAppDb(db), 'weapons', repeated.id)).toMatchObject({ revision: 3 });
  });

  test('allows only one concurrent publication against the same revision', async () => {
    const db = createTestDb();
    const firstRows = [{ title: { name: 'Concurrent Weapon A', element: 'Fire', type: 'Sword', series: 'Omega' } }];
    const secondRows = [{ title: { name: 'Concurrent Weapon B', element: 'Water', type: 'Staff', series: 'Omega' } }];
    const first = await publicationFor('weapons', firstRows, 0);
    const second = await publicationFor('weapons', secondRows, 0);

    const results = await Promise.all([
      publishRegistrySnapshot(asAppDb(db), 'weapons', first, firstRows, TARGET),
      publishRegistrySnapshot(asAppDb(db), 'weapons', second, secondRows, TARGET)
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(['COMMITTED', 'CONFLICT']);
    expect(await readRegistryHead(asAppDb(db), 'weapons')).toMatchObject({ revision: 1 });
    expect(await db.select().from(schema.registrySyncReceipts)).toHaveLength(1);
    const winner = results[0].status === 'COMMITTED' ? firstRows[0].title.name : secondRows[0].title.name;
    const loser = winner === firstRows[0].title.name ? secondRows[0].title.name : firstRows[0].title.name;
    expect(await db.select().from(schema.weapons).where(eq(schema.weapons.name, winner))).toHaveLength(1);
    expect(await db.select().from(schema.weapons).where(eq(schema.weapons.name, loser))).toHaveLength(0);
  });

  test('reports UNCHANGED without rewriting registry rows when content matches the current checksum', async () => {
    const db = createTestDb();
    const first = await publicationFor('summons', summonRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'summons', first, summonRows, TARGET)).status).toBe('COMMITTED');

    await db.delete(schema.registrySyncReceipts).where(and(
      eq(schema.registrySyncReceipts.registryType, 'summons'),
      eq(schema.registrySyncReceipts.publicationId, first.id)
    ));
    const second = await publicationFor('summons', summonRows, 1);
    const unchanged = await publishRegistrySnapshot(asAppDb(db), 'summons', second, summonRows, TARGET);
    expect(unchanged.success).toBe(true);
    expect(unchanged.status).toBe('UNCHANGED');
    expect(unchanged.revision).toBe(1);
    expect(unchanged.registryWritesSkipped).toBe(true);
    expect(unchanged.receipt).toMatchObject({ publicationId: second.id, revision: 1, contentChecksum: second.contentChecksum });
    const head = await readRegistryHead(asAppDb(db), 'summons');
    expect(head).toMatchObject({ revision: 1, contentChecksum: second.contentChecksum, publicationId: second.id });
    expect(await readRegistryReceipt(asAppDb(db), 'summons', second.id)).toMatchObject({ revision: 1, publicationId: second.id });

    const replay = await publishRegistrySnapshot(asAppDb(db), 'summons', second, summonRows, TARGET);
    expect(replay.status).toBe('ALREADY_COMMITTED');
    expect(await db.select().from(schema.registrySyncReceipts)).toHaveLength(1);
  });

  test('legacy imports and admin registry mutations advance revisions and invalidate publication baselines', async () => {
    const db = createTestDb();
    const userId = 'publish-invalidation-user';
    await seedUser(db, userId);

    const first = await publicationFor('characters', characterRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'characters', first, characterRows, TARGET)).status).toBe('COMMITTED');

    await importRegistryRows(asAppDb(db), 'characters', [
      { title: { name: 'Legacy Character', element: 'Wind', series: 'Standard' } }
    ]);
    const afterLegacy = await readRegistryHead(asAppDb(db), 'characters');
    expect(afterLegacy).toMatchObject({ revision: 2, publicationId: null, targetOrigin: null });
    expect(afterLegacy?.contentChecksum).toMatch(/^[0-9a-f]{64}$/);
    const staleRows = [{ title: { name: 'New Character', element: 'Water', series: 'Standard' } }];
    const staleAfterLegacy = await publicationFor('characters', staleRows, 1);
    expect((await publishRegistrySnapshot(asAppDb(db), 'characters', staleAfterLegacy, staleRows, TARGET)).status).toBe('CONFLICT');

    const character = await createCharacter(asAppDb(db), userId, {
      name: 'Admin Character',
      element: 'Wind',
      version: 'Standard'
    });
    expect(await readRegistryHead(asAppDb(db), 'characters')).toMatchObject({ revision: 3, contentChecksum: null });
    await updateCharacter(asAppDb(db), userId, { id: character.id, name: 'Admin Character Renamed' });
    expect(await readRegistryHead(asAppDb(db), 'characters')).toMatchObject({ revision: 4, contentChecksum: null });

    await createWeapon(asAppDb(db), { name: 'Admin Weapon', element: 'Fire', type: 'Sword', series: 'Omega' });
    expect(await readRegistryHead(asAppDb(db), 'weapons')).toMatchObject({ revision: 1, contentChecksum: null });
    await createSummon(asAppDb(db), { name: 'Admin Summon', element: 'Water', series: 'Omega' });
    expect(await readRegistryHead(asAppDb(db), 'summons')).toMatchObject({ revision: 1, contentChecksum: null });

    const weapons = await publicationFor('weapons', weaponRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', weapons, weaponRows, TARGET)).status).toBe('CONFLICT');
  });

  test('preserves user-owned copy and ownership state while updating registry metadata', async () => {
    const db = createTestDb();
    const userId = 'publish-preserve-user-data';
    await seedUser(db, userId);

    const chars = await publicationFor('characters', characterRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'characters', chars, characterRows, TARGET)).status).toBe('COMMITTED');
    const character = await db.select().from(schema.characters).where(eq(schema.characters.name, 'Alexiel (Grand)')).get();
    await db.insert(schema.characterOwnership).values({
      userId,
      characterId: character!.id,
      isOwned: true,
      notes: 'user note',
      level: 90
    });

    const weapons = await publicationFor('weapons', weaponRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', weapons, weaponRows, TARGET)).status).toBe('COMMITTED');
    const weapon = await db.select().from(schema.weapons).where(eq(schema.weapons.name, 'Ixaba')).get();
    await db.insert(schema.weaponCopies).values({ userId, weaponId: weapon!.id, stars: 4, quantity: 2, notes: 'keep me' });
    const summon = await publicationFor('summons', summonRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'summons', summon, summonRows, TARGET)).status).toBe('COMMITTED');
    const summonRow = await db.select().from(schema.summons).where(eq(schema.summons.name, 'Tiamat Omega')).get();
    await db.insert(schema.summonCopies).values({ userId, summonId: summonRow!.id, stars: 5, quantity: 1, notes: 'summon note' });

    const updatedCharacters = [{ title: { name: 'Alexiel', element: 'Water', series: 'Grand' } }];
    const charsUpdate = await publicationFor('characters', updatedCharacters, 1);
    expect((await publishRegistrySnapshot(asAppDb(db), 'characters', charsUpdate, updatedCharacters, TARGET)).status).toBe('COMMITTED');
    const updatedWeapons = [{ title: { name: 'Ixaba', element: 'Water', type: 'Katana', series: 'Primal' } }];
    const weaponsUpdate = await publicationFor('weapons', updatedWeapons, 1);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', weaponsUpdate, updatedWeapons, TARGET)).status).toBe('COMMITTED');
    const updatedSummons = [{ title: { name: 'Tiamat Omega', element: 'Water', series: 'Omega' } }];
    const summonsUpdate = await publicationFor('summons', updatedSummons, 1);
    expect((await publishRegistrySnapshot(asAppDb(db), 'summons', summonsUpdate, updatedSummons, TARGET)).status).toBe('COMMITTED');

    const ownership = await db.select().from(schema.characterOwnership).where(eq(schema.characterOwnership.userId, userId)).get();
    expect(ownership).toMatchObject({ isOwned: true, notes: 'user note', level: 90 });
    expect((await db.select().from(schema.characters).where(eq(schema.characters.name, 'Alexiel (Grand)')).get())?.element).toBe('Water');
    const copy = await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, userId)).get();
    expect(copy).toMatchObject({ stars: 4, quantity: 2, notes: 'keep me' });
    expect((await db.select().from(schema.weapons).where(eq(schema.weapons.name, 'Ixaba')).get())?.element).toBe('Water');
    const summonCopy = await db.select().from(schema.summonCopies).where(eq(schema.summonCopies.userId, userId)).get();
    expect(summonCopy).toMatchObject({ stars: 5, quantity: 1, notes: 'summon note' });
  });

  test('bounds receipt history without resetting the revision counter', async () => {
    const db = createTestDb();
    for (let index = 0; index < 55; index++) {
      const rows = [{ title: { name: `Weapon ${index}`, element: 'Fire', type: 'Sword', series: 'Omega' } }];
      const publication = await publicationFor('weapons', rows, index);
      const result = await publishRegistrySnapshot(asAppDb(db), 'weapons', publication, rows, TARGET);
      expect(result.status).toBe('COMMITTED');
      expect(result.revision).toBe(index + 1);
    }
    const head = await readRegistryHead(asAppDb(db), 'weapons');
    expect(head?.revision).toBe(55);
    const receipts = await db.select().from(schema.registrySyncReceipts);
    expect(receipts).toHaveLength(50);
    expect(receipts.some((receipt) => receipt.revision === 1)).toBe(false);
    expect(receipts.some((receipt) => receipt.revision === 55)).toBe(true);
    const pruned = await buildReceiptPruneStatement(asAppDb(db), 'weapons');
    expect(pruned).toBeTruthy();
  });

  test('rejects reuse of a pruned publication identity with different content', async () => {
    const db = createTestDb();
    const firstRows = [{ title: { name: 'Weapon 0', element: 'Fire', type: 'Sword', series: 'Omega' } }];
    const first = await publicationFor('weapons', firstRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', first, firstRows, TARGET)).status).toBe('COMMITTED');

    for (let index = 1; index <= 50; index++) {
      const rows = [{ title: { name: `Weapon ${index}`, element: 'Fire', type: 'Sword', series: 'Omega' } }];
      const publication = await publicationFor('weapons', rows, index);
      expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', publication, rows, TARGET)).status).toBe('COMMITTED');
    }
    expect(await readRegistryReceipt(asAppDb(db), 'weapons', first.id)).toBeNull();

    const changedRows = [{ title: { name: 'Weapon 0', element: 'Water', type: 'Sword', series: 'Omega' } }];
    const reused = { ...(await publicationFor('weapons', changedRows, 51)), id: first.id };
    const result = await publishRegistrySnapshot(asAppDb(db), 'weapons', reused, changedRows, TARGET);
    expect(result).toMatchObject({ success: false, status: 'INVALID', code: 'publication_id_reused' });
    expect(await readRegistryHead(asAppDb(db), 'weapons')).toMatchObject({ revision: 51 });
  });

  test('rolls back head, registry, and receipt writes together when D1 batch fails', async () => {
    const { db, state } = createD1BatchTestDb();
    const first = await publicationFor('weapons', weaponRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', first, weaponRows, TARGET)).status).toBe('COMMITTED');

    const secondRows = [{ title: { name: 'Rollback Weapon', element: 'Water', type: 'Staff', series: 'Omega' } }];
    const second = await publicationFor('weapons', secondRows, 1);
    state.failAfterWrites = true;
    await expect(publishRegistrySnapshot(asAppDb(db), 'weapons', second, secondRows, TARGET)).rejects.toThrow('synthetic D1 batch failure');
    state.failAfterWrites = false;

    const head = await readRegistryHead(asAppDb(db), 'weapons');
    expect(head).toMatchObject({ revision: 1, contentChecksum: first.contentChecksum, publicationId: first.id });
    const names = (await db.select().from(schema.weapons)).map((row) => row.name).sort();
    expect(names).toEqual(['Ixaba', 'Joyeuse']);
    expect(await readRegistryReceipt(asAppDb(db), 'weapons', second.id)).toBeNull();
    expect(await db.select().from(schema.registrySyncReceipts)).toHaveLength(1);
  });

  test('enforces the receipt guard at the database boundary inside an atomic batch', async () => {
    const db = createTestDb();
    const first = await publicationFor('summons', summonRows, 0);
    expect((await publishRegistrySnapshot(asAppDb(db), 'summons', first, summonRows, TARGET)).status).toBe('COMMITTED');

    const guardInsert = db.insert(schema.registrySyncReceipts).values({
      registryType: 'summons',
      publicationId: uniqueId('guard-bad'),
      revision: 2,
      contentChecksum: 'f'.repeat(64),
      recordCount: 1,
      schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
      targetOrigin: TARGET,
      createdAt: Date.now()
    });
    const registryWrite = db.insert(schema.summons).values({
      name: 'Should Roll Back',
      element: 'Fire',
      series: 'Omega'
    });
    await expect(executeAtomicBatch(asAppDb(db), [
      db.update(schema.registrySyncHeads).set({ revision: 2 }).where(and(
        eq(schema.registrySyncHeads.registryType, 'summons'),
        eq(schema.registrySyncHeads.revision, 999)
      )),
      registryWrite,
      guardInsert
    ])).rejects.toThrow('registry_sync_guard_failed');

    expect(await db.select().from(schema.summons).where(eq(schema.summons.name, 'Should Roll Back'))).toHaveLength(0);
    expect(await readRegistryHead(asAppDb(db), 'summons')).toMatchObject({ revision: 1, contentChecksum: first.contentChecksum, publicationId: first.id });
  });

  test('accepts the publication envelope in schema validation and resolves target origin from server configuration', () => {
    const publication = {
      id: uniqueId('envelope'),
      registry: 'weapons',
      schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
      contentChecksum: 'a'.repeat(64),
      recordCount: 1,
      expectedRevision: 0,
      targetOrigin: TARGET
    };
    expect(syncImportSchemas.weapons.safeParse({ rows: weaponRows, publication }).success).toBe(true);
    expect(registryPublicationSchema.safeParse(publication).success).toBe(true);
    expect(registryPublicationSchema.safeParse({ ...publication, extra: true }).success).toBe(false);
    expect(registryPublicationSchema.safeParse({ ...publication, contentChecksum: 'A'.repeat(64) }).success).toBe(false);
    expect(registryPublicationSchema.safeParse({ ...publication, id: 'short' }).success).toBe(false);
    expect(registryPublicationSchema.safeParse({ ...publication, targetOrigin: `${TARGET}/path` }).success).toBe(false);

    const configured = resolveRegistryTargetOrigin(
      new Request('https://preview.example/api/sync/import/weapons'),
      { PUBLIC_SITE_URL: 'https://configured.example/path' }
    );
    expect(configured).toBe('https://configured.example');
    const fallback = resolveRegistryTargetOrigin(
      new Request('https://request.example/api/sync/import/weapons'),
      {}
    );
    expect(fallback).toBe('https://request.example');
  });
});
