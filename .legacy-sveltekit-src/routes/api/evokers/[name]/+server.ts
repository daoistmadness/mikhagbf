import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import * as v from 'valibot';
import { and, eq } from 'drizzle-orm';
import { evokers } from '../../../../../schema';
import { _serializeEvokerRow } from '../+server';

// Note: Keep EvokerUpdateSchema unexported. SvelteKit endpoint route files (+server.ts) 
// strictly validate named exports; exporting non-handler utilities will break the build.
const EvokerUpdateSchema = v.object({
	obtained: v.optional(v.boolean()),
	uncap_stage: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(5))),
	sephira_domain: v.optional(v.boolean()),
	nwf_weapon_stage: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3))),
	domain_summon: v.optional(v.boolean()),
	providence_key_stage: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3)))
});

async function readJson<T>(request: Request): Promise<T | null> {
	try {
		return (await request.json()) as T;
	} catch {
		return null;
	}
}

export const PUT: RequestHandler = async ({ params, request, platform, locals }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	const name = params.name;
	if (!name) {
		return apiError(400, 'VALIDATION_ERROR', 'Name parameter is required.');
	}

	const db = getDb(env);
	const userId = locals.user!.id;

	// Verify that the Evoker exists (404 check)
	const existing = await db.select().from(evokers).where(and(eq(evokers.userId, userId), eq(evokers.name, name))).get();
	if (!existing) {
		return apiError(404, 'NOT_FOUND', `Evoker with name "${name}" not found.`);
	}

	const body = await readJson(request);
	const result = v.safeParse(EvokerUpdateSchema, body);

	if (!result.success) {
		return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);
	}

	const fields = result.output;
	const now = Date.now();
	const sephiraDomain = fields.sephira_domain ?? fields.domain_summon;
	const nwfWeaponStage = fields.nwf_weapon_stage ?? fields.providence_key_stage;

	const insertValues = {
		userId,
		name,
		obtained: fields.obtained !== undefined ? (fields.obtained ? 1 : 0) : existing.obtained,
		uncapStage: fields.uncap_stage !== undefined ? fields.uncap_stage : existing.uncapStage,
		sephiraDomain: sephiraDomain !== undefined ? (sephiraDomain ? 1 : 0) : existing.sephiraDomain,
		nwfWeaponStage: nwfWeaponStage !== undefined ? nwfWeaponStage : existing.nwfWeaponStage,
		updatedAt: now
	};

	const updateValues: Record<string, any> = {
		updatedAt: now
	};
	if (fields.obtained !== undefined) updateValues.obtained = fields.obtained ? 1 : 0;
	if (fields.uncap_stage !== undefined) updateValues.uncapStage = fields.uncap_stage;
	if (sephiraDomain !== undefined) updateValues.sephiraDomain = sephiraDomain ? 1 : 0;
	if (nwfWeaponStage !== undefined) updateValues.nwfWeaponStage = nwfWeaponStage;

	await db
		.insert(evokers)
		.values(insertValues)
		.onConflictDoUpdate({
			target: [evokers.userId, evokers.name],
			set: updateValues
		});

	const updated = await db.select().from(evokers).where(and(eq(evokers.userId, userId), eq(evokers.name, name))).get();
	return apiOk(_serializeEvokerRow(updated!));
};
