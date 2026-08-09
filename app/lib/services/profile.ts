import { eq } from 'drizzle-orm';
import { accountProfile } from '../../db/schema';
import type { AppDb } from '../auth';

export type AccountProfile = {
  rank: number | null;
  default_mc_class: string | null;
  master_level: number | null;
  hard_mode_unlocked: boolean;
  notes: string | null;
  updated_at?: number | null;
};

export function serializeAccountProfile(row: typeof accountProfile.$inferSelect | undefined): AccountProfile {
  return {
    rank: row?.rank ?? null,
    default_mc_class: row?.defaultMcClass ?? null,
    master_level: row?.masterLevel ?? null,
    hard_mode_unlocked: Boolean(row?.hardModeUnlocked ?? 0),
    notes: row?.notes ?? null,
    updated_at: row?.updatedAt ?? null
  };
}

export async function getAccountProfile(db: AppDb, userId: string) {
  const row = await db.select().from(accountProfile).where(eq(accountProfile.userId, userId)).get();
  return serializeAccountProfile(row);
}
