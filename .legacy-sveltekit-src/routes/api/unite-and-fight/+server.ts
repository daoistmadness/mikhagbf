import { type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import * as v from 'valibot';
import { eq } from 'drizzle-orm';
import { uniteAndFight, VALID_TIERS } from '../../../../schema';

// Note: Keep UniteAndFightUpdateSchema unexported. SvelteKit endpoint route files (+server.ts) 
// strictly validate named exports; exporting non-handler utilities will break the build.
const UniteAndFightUpdateSchema = v.object({
  tier: v.nullable(v.picklist(VALID_TIERS)),
});

type UniteAndFightSelect = typeof uniteAndFight.$inferSelect;

function serializeUniteRow(row: UniteAndFightSelect | null) {
  return {
    tier: row?.tier ?? null,
    updated_at: row?.updatedAt ?? null,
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
  const row = await db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, userId)).get();
  return apiOk(serializeUniteRow(row ?? null));
};

export const PUT: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const body = await readJson(request);
  const result = v.safeParse(UniteAndFightUpdateSchema, body);

  if (!result.success) {
    return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);
  }

  const fields = result.output;

  await db
    .insert(uniteAndFight)
    .values({
      userId,
      tier: fields.tier,
      updatedAt: Date.now(),
    })
    .onConflictDoUpdate({
      target: uniteAndFight.userId,
      set: {
        tier: fields.tier,
        updatedAt: Date.now(),
      },
    });

  const updated = await db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, userId)).get();
  return apiOk(serializeUniteRow(updated ?? null));
};
