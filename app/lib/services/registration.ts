import { eq } from 'drizzle-orm';
import {
  accountProfile,
  eternals,
  evokers,
  proudQuests,
  sandboxZones,
  uniteAndFight
} from '../../db/schema';
import type { AppDb } from '../auth';
import { ETERNAL_NAMES, EVOKER_NAMES, PROUD_QUEST_NAMES, SANDBOX_ZONE_ROWS } from '../progression-constants';

export async function seedNewUser(db: AppDb, userId: string) {
  const statements = [
    db.insert(accountProfile).values({ userId }).onConflictDoNothing(),
    db.insert(uniteAndFight).values({ userId }).onConflictDoNothing(),
    db.insert(eternals).values(ETERNAL_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing(),
    db.insert(evokers).values(EVOKER_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing(),
    db.insert(sandboxZones).values(SANDBOX_ZONE_ROWS.map((row) => ({ userId, ...row }))).onConflictDoNothing(),
    db.insert(proudQuests).values(PROUD_QUEST_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing()
  ];

  if (typeof (db as any).batch === 'function') {
    await (db as any).batch(statements as any);
    return;
  }

  for (const statement of statements) await statement;
}

export async function ensureProgressionSeeded(db: AppDb, userId: string) {
  const existing = await db
    .select({ id: sandboxZones.id })
    .from(sandboxZones)
    .where(eq(sandboxZones.userId, userId))
    .limit(1)
    .get();

  if (!existing) await seedNewUser(db, userId);
}
