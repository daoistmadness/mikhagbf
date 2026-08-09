import { type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import * as v from 'valibot';
import { eq } from 'drizzle-orm';
import { accountProfile } from '../../../../schema';

// Note: Keep ProfileUpdateSchema unexported. SvelteKit endpoint route files (+server.ts) 
// strictly validate named exports; exporting non-handler utilities will break the build.
const ProfileUpdateSchema = v.object({
  rank:                v.optional(v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1)))),
  default_mc_class:    v.optional(v.nullable(v.pipe(v.string(), v.maxLength(64)))),
  master_level:        v.optional(v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(30)))),
  hard_mode_unlocked:  v.optional(v.boolean()),
  notes:               v.optional(v.nullable(v.pipe(v.string(), v.maxLength(500)))),
});

type AccountProfileSelect = typeof accountProfile.$inferSelect;

function serializeProfileRow(row: AccountProfileSelect | null) {
  return {
    rank:                row?.rank ?? null,
    default_mc_class:    row?.defaultMcClass ?? null,
    master_level:        row?.masterLevel ?? null,
    hard_mode_unlocked:  Boolean(row?.hardModeUnlocked ?? 0),
    notes:               row?.notes ?? null,
    updated_at:          row?.updatedAt ?? null,
  };
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export const GET: RequestHandler = async ({ platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const row = await db.select().from(accountProfile).where(eq(accountProfile.userId, userId)).get();
  return apiOk(serializeProfileRow(row ?? null));
};

export const PUT: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const body = await readJson(request);
  const result = v.safeParse(ProfileUpdateSchema, body);

  if (!result.success) {
    return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);
  }

  const fields = result.output;

  await db
    .insert(accountProfile)
    .values({
      userId,
      rank:               fields.rank ?? null,
      defaultMcClass:     fields.default_mc_class ?? null,
      masterLevel:        fields.master_level ?? null,
      hardModeUnlocked:   fields.hard_mode_unlocked != null
                            ? (fields.hard_mode_unlocked ? 1 : 0)
                            : 0,
      notes:              fields.notes ?? null,
      updatedAt:          Date.now(),
    })
    .onConflictDoUpdate({
      target: accountProfile.userId,
      set: {
        ...(fields.rank              !== undefined && { rank: fields.rank }),
        ...(fields.default_mc_class  !== undefined && { defaultMcClass: fields.default_mc_class }),
        ...(fields.master_level      !== undefined && { masterLevel: fields.master_level }),
        ...(fields.hard_mode_unlocked !== undefined && {
          hardModeUnlocked: fields.hard_mode_unlocked ? 1 : 0
        }),
        ...(fields.notes             !== undefined && { notes: fields.notes }),
        updatedAt: Date.now(),
      },
    });

  const updated = await db.select().from(accountProfile).where(eq(accountProfile.userId, userId)).get();
  return apiOk(serializeProfileRow(updated ?? null));
};
