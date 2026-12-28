import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import * as schema from '../app/db/schema';
import { ETERNAL_NAMES, EVOKER_NAMES, PROUD_QUEST_NAMES, SANDBOX_ZONE_ROWS } from '../app/lib/progression-constants';
import { buildRosterExport } from '../app/lib/services/export';
import { listProgression, updateProgression } from '../app/lib/services/progression';
import { disablePublicExport, enablePublicExport, getPublicExportStatus, resolvePublicExportUserId } from '../app/lib/services/public-export';
import { checkLoginRateLimit, checkPublicExportMutationRateLimit, checkShareRateLimit } from '../app/lib/services/rate-limiter';
import { buildReadinessReport } from '../app/lib/services/readiness-service';
import { getDailyPeriodKey, getRecurringTasks, getWeeklyPeriodKey, upsertRecurringStatus } from '../app/lib/services/recurring-tasks';
import { seedNewUser } from '../app/lib/services/registration';
import { importRegistryRows } from '../app/lib/services/sync';
import type { AppDb } from '../app/lib/auth';
import { copySchema, exportQuerySchema } from '../app/lib/validation/p1-p2';
import { syncImportSchemas } from '../app/lib/validation/wiki-sync';
import { createTestDb, seedUser } from './helpers/test-db';

describe('Account, Tasks, Sync & Integration Services', () => {
  test('registration seeds every user-owned progression table', async () => {
    const db = createTestDb();
    const userId = 'p0-registration-user';
    await seedUser(db, userId);

    await seedNewUser(db as any, userId);

    expect((await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId))).length).toBe(1);
    expect((await db.select().from(schema.uniteAndFight).where(eq(schema.uniteAndFight.userId, userId))).length).toBe(1);
    expect((await db.select().from(schema.eternals).where(eq(schema.eternals.userId, userId))).length).toBe(ETERNAL_NAMES.length);
    expect((await db.select().from(schema.evokers).where(eq(schema.evokers.userId, userId))).length).toBe(EVOKER_NAMES.length);
    expect((await db.select().from(schema.sandboxZones).where(eq(schema.sandboxZones.userId, userId))).length).toBe(SANDBOX_ZONE_ROWS.length);
    expect((await db.select().from(schema.proudQuests).where(eq(schema.proudQuests.userId, userId))).length).toBe(PROUD_QUEST_NAMES.length);
  });

  test('login and share limits are independent and block the eleventh request', async () => {
    const db = createTestDb();
    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await checkLoginRateLimit(db as any, '203.0.113.10')).allowed).toBe(true);
      expect((await checkShareRateLimit(db as any, '203.0.113.10')).allowed).toBe(true);
    }
    expect((await checkLoginRateLimit(db as any, '203.0.113.10')).allowed).toBe(false);
    expect((await checkShareRateLimit(db as any, '203.0.113.10')).allowed).toBe(false);
    expect((await checkLoginRateLimit(db as any, '203.0.113.11')).allowed).toBe(true);
  });

  test('public export mutations are limited per user after twenty requests', async () => {
    const db = createTestDb();
    for (let attempt = 0; attempt < 20; attempt++) {
      expect((await checkPublicExportMutationRateLimit(db as any, 'user-a')).allowed).toBe(true);
    }
    expect((await checkPublicExportMutationRateLimit(db as any, 'user-a')).allowed).toBe(false);
    expect((await checkPublicExportMutationRateLimit(db as any, 'user-b')).allowed).toBe(true);
  });

  test('live roster export only includes the authenticated user copy state', async () => {
    const db = createTestDb();
    const userId = 'p0-export-user';
    const otherUserId = 'p0-other-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    await seedNewUser(db as any, userId);
    await seedNewUser(db as any, otherUserId);

    const [character] = await db.insert(schema.characters).values({ name: 'P0 Character', element: 'Fire', version: 'Standard' }).returning();
    const [weapon] = await db.insert(schema.weapons).values({ name: 'P0 Weapon', element: 'Fire', type: 'Sword', series: 'Other' }).returning();
    await db.insert(schema.characterOwnership).values({ userId, characterId: character.id, isOwned: true });
    await db.insert(schema.weaponCopies).values({ userId: otherUserId, weaponId: weapon.id, stars: 3, quantity: 1 });

    const payload = await buildRosterExport(db as any, userId);
    expect(payload.meta.schema_version).toBe('2.2.0');
    expect(payload.characters.some((row: { name: string; is_owned: boolean }) => row.name === 'P0 Character' && row.is_owned)).toBe(true);
    expect(payload.weapons.some((row: { name: string }) => row.name === 'P0 Weapon')).toBe(false);
  });

  test('recurring tasks seed templates, use stable period keys, and isolate status by user', async () => {
    const db = createTestDb();
    const userId = 'p1-task-user';
    const otherUserId = 'p1-other-task-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    expect(getDailyPeriodKey(new Date(2026, 7, 8))).toBe('2026-08-08');
    expect(getWeeklyPeriodKey(new Date(2026, 7, 8))).toMatch(/^2026-W\d{2}$/);
    const userTasks = await getRecurringTasks(db as any, { userId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) });
    const otherTasks = await getRecurringTasks(db as any, { userId: otherUserId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) });
    expect(userTasks.length).toBeGreaterThan(0);
    await upsertRecurringStatus(db as any, userId, userTasks[0].id, userTasks[0].period_key, { isCompleted: true, completedAt: Date.now() });
    expect((await getRecurringTasks(db as any, { userId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) })).find((task: any) => task.id === userTasks[0].id)?.status.is_completed).toBe(true);
    expect((await getRecurringTasks(db as any, { userId: otherUserId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) })).find((task: any) => task.id === otherTasks[0].id)?.status.is_completed).toBe(false);
  });

  test('readiness report scopes user-owned grids, teams, copies, and recurring state', async () => {
    const db = createTestDb();
    const userId = 'p2-readiness-user';
    const otherUserId = 'p2-other-readiness-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [weapon] = await db.insert(schema.weapons).values({ name: 'P2 Readiness Weapon', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    await db.insert(schema.weaponCopies).values({ userId: otherUserId, weaponId: weapon.id, stars: 5, quantity: 1 });
    const report = await buildReadinessReport(db as any, userId);
    expect(report.data.elements).toHaveLength(6);
    expect(report.data.aiExportChecks.find((check: any) => check.key === 'weaponCopyStates')?.ready).toBe(false);
    expect(report.data.routineSummary.daily_total).toBeGreaterThan(0);
  });

  test('public sharing is opt-in, user-scoped, and regenerates its public slug', async () => {
    const db = createTestDb();
    const appDb = db as unknown as AppDb;
    const userId = 'p2-public-share-user';
    const otherUserId = 'p2-other-public-share-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);

    expect(await resolvePublicExportUserId(appDb, 'missing-slug')).toBeNull();
    const enabled = await enablePublicExport(appDb, userId, 'https://app.example');
    expect(enabled.enabled).toBe(true);
    expect(enabled.slug).toMatch(/^[a-z0-9]{16}$/);
    expect(enabled.url).toBe(`https://app.example/share/${enabled.slug}`);
    expect(await resolvePublicExportUserId(appDb, enabled.slug!)).toBe(userId);
    expect(await getPublicExportStatus(appDb, otherUserId, 'https://app.example')).toEqual({ enabled: false, slug: null, url: null });

    const disabled = await disablePublicExport(appDb, userId, 'https://app.example');
    expect(disabled.enabled).toBe(false);
    expect(await resolvePublicExportUserId(appDb, enabled.slug!)).toBeNull();
  });

  test('registry imports preserve user copy state and existing image metadata', async () => {
    const db = createTestDb();
    const appDb = db as unknown as AppDb;
    const userId = 'p2-sync-user';
    await seedUser(db, userId);
    const [existing] = await db.insert(schema.weapons).values({ name: 'Sync Weapon', element: 'Fire', type: 'Sword', series: 'Omega', imageFile: 'original.png', imageUrl: 'https://gbf.wiki/images/original.png', imageSyncedAt: 123 }).returning();
    await db.insert(schema.weaponCopies).values({ userId, weaponId: existing.id, stars: 5, quantity: 2, transcendenceLevel: 4 });
    const result = await importRegistryRows(appDb, 'weapons', [
      { title: { name: 'Sync Weapon', element: 'Water', type: 'sabre', series: 'Primal' } },
      { title: { name: 'Second Sync Weapon', element: 'Light', type: 'staff', series: 'Dark Opus' } }
    ]);
    expect(result).toMatchObject({ success: true, received: 2, processed: 2 });
    expect((await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, userId))).map((row) => [row.stars, row.quantity, row.transcendenceLevel])).toEqual([[5, 2, 4]]);
    const rows = await db.select().from(schema.weapons);
    expect(rows.find((row) => row.name === 'Sync Weapon')).toMatchObject({ element: 'Water', series: 'Primal', imageFile: 'original.png', imageUrl: 'https://gbf.wiki/images/original.png', imageSyncedAt: 123 });
    expect(rows.find((row) => row.name === 'Second Sync Weapon')?.type).toBe('Staff');
  });

  test('registry imports deduplicate canonical names and preserve character variants', async () => {
    const db = createTestDb();
    const appDb = db as unknown as AppDb;
    const rows = [
      { title: { name: 'Alexiel', series: 'Grand' } },
      { title: { name: 'Alexiel (Grand)' } },
      { title: { name: 'Alexiel', series: 'Summer' } }
    ];
    const result = await importRegistryRows(appDb, 'characters', rows);
    expect(result).toMatchObject({ received: 3, processed: 2, duplicates: 1 });
    expect((await db.select().from(schema.characters)).map((row) => row.name)).toEqual(['Alexiel (Grand)', 'Alexiel (Summer)']);
  });

  test('registry import failure rolls back every write and a retry applies the full snapshot', async () => {
    const db = createTestDb();
    const appDb = db as unknown as AppDb;
    const user = 'p2-sync-partial-user';
    await seedUser(db, user);
    const [existing] = await db.insert(schema.weapons).values({ name: 'Partial Sync Weapon 0', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    await db.insert(schema.weaponCopies).values({ userId: user, weaponId: existing.id, stars: 4, quantity: 3 });

    db.$client.run(`CREATE TRIGGER fail_second_sync_chunk BEFORE INSERT ON weapons WHEN NEW.name = 'Partial Sync Trigger' BEGIN SELECT RAISE(ABORT, 'synthetic chunk failure'); END`);
    const rows = Array.from({ length: 11 }, (_, index) => ({
      title: {
        name: index === 10 ? 'Partial Sync Trigger' : `Partial Sync Weapon ${index}`,
        element: 'Water',
        type: 'Sword',
        series: 'Omega'
      }
    }));
    await expect(importRegistryRows(appDb, 'weapons', rows)).rejects.toThrow();
    expect((await db.select().from(schema.weapons)).map((row) => row.name)).toEqual(['Partial Sync Weapon 0']);
    expect((await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, user))).map((row) => row.stars)).toEqual([4]);

    db.$client.run('DROP TRIGGER fail_second_sync_chunk');
    const retried = await importRegistryRows(appDb, 'weapons', rows);
    expect(retried).toMatchObject({ success: true, type: 'weapons', received: 11, processed: 11, duplicates: 0, chunks: 2 });
    expect((await db.select().from(schema.weapons)).length).toBe(11);
    expect((await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, user))).map((row) => row.stars)).toEqual([4]);
  });

  test('progression trackers seed, update, serialize, and isolate each account', async () => {
    const db = createTestDb();
    const userId = 'p2-progression-user';
    const otherUserId = 'p2-other-progression-user';
    await seedUser(db, userId); await seedUser(db, otherUserId);
    const eternals = await listProgression(db as any, userId, 'eternals');
    const evokers = await listProgression(db as any, userId, 'evokers');
    const zones = await listProgression(db as any, userId, 'sandbox-zones');
    const quests = await listProgression(db as any, userId, 'proud-quests');
    expect(eternals).toHaveLength(ETERNAL_NAMES.length); expect(evokers).toHaveLength(EVOKER_NAMES.length); expect(zones).toHaveLength(SANDBOX_ZONE_ROWS.length); expect(quests).toHaveLength(PROUD_QUEST_NAMES.length);
    await updateProgression(db as any, userId, 'eternals', eternals[0].name, { obtained: true, transcendence_stage: 525 });
    await updateProgression(db as any, userId, 'sandbox-zones', zones[0].name, { unlocked: true, boss_cleared: true });
    await updateProgression(db as any, userId, 'proud-quests', quests[0].name, { cleared: true });
    expect((await listProgression(db as any, userId, 'eternals'))[0]).toMatchObject({ obtained: true, transcendence_stage: 525 });
    expect((await listProgression(db as any, userId, 'sandbox-zones'))[0]).toMatchObject({ unlocked: true, boss_cleared: true });
    expect((await listProgression(db as any, userId, 'proud-quests'))[0]).toMatchObject({ cleared: true });
    expect((await listProgression(db as any, otherUserId, 'eternals'))[0].obtained).toBe(false);
  });

  test('P1/P2 request schemas reject invalid copy, export, and sync payloads', () => {
    expect(copySchema.safeParse({ stars: 6, transcendence_level: 0 }).success).toBe(false);
    expect(copySchema.safeParse({ stars: 5, quantity: 2, transcendence_level: 5 }).success).toBe(true);
    expect(exportQuerySchema.safeParse({ scope: 'characters' }).success).toBe(true);
    expect(exportQuerySchema.safeParse({ scope: 'invalid' }).success).toBe(false);
    expect(syncImportSchemas.characters.safeParse({ rows: [{ title: { name: 'Valid' } }] }).success).toBe(true);
    expect(syncImportSchemas.characters.safeParse({ rows: [] }).success).toBe(false);
  });

  test('Recurring task period-key rollover marks completed task in prior period as incomplete in next period', async () => {
    const db = createTestDb();
    const userId = 'task-rollover-user';
    await seedUser(db, userId);

    const oldPeriodKey = '2026-08-01';
    const newPeriodKey = '2026-08-02';

    const seededTasks = await getRecurringTasks(db as any, { userId, periodKey: oldPeriodKey });
    const rolloverTemplateId = seededTasks[0].id;
    await upsertRecurringStatus(db as any, userId, rolloverTemplateId, oldPeriodKey, { isCompleted: true });

    const oldTasks = await getRecurringTasks(db as any, { userId, periodKey: oldPeriodKey });
    expect(oldTasks.find((t: any) => t.id === rolloverTemplateId)?.status.is_completed).toBe(true);

    const newTasks = await getRecurringTasks(db as any, { userId, periodKey: newPeriodKey });
    expect(newTasks.find((t: any) => t.id === rolloverTemplateId)?.status.is_completed).toBe(false);
  });
});
