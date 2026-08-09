import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import * as v from 'valibot';
import { and, eq } from 'drizzle-orm';
import { eternals } from '../../../../../schema';
import { _serializeEternalRow } from '../+server';

const VALID_TRANSCENDENCE_STAGES = [0, 515, 520, 525, 530, 535] as const;

// Note: Keep EternalUpdateSchema unexported. SvelteKit endpoint route files (+server.ts) 
// strictly validate named exports; exporting non-handler utilities will break the build.
const EternalUpdateSchema = v.object({
	obtained: v.optional(v.boolean()),
	uncap_stage: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(5))),
	revenant_weapon: v.optional(v.boolean()),
	revenant_weapon_flb: v.optional(v.boolean()),
	domain_weapon: v.optional(v.boolean()),
	domain_weapon_flb: v.optional(v.boolean()),
	transcendence_stage: v.optional(v.picklist(VALID_TRANSCENDENCE_STAGES))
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

	// Verify that the Eternal exists (404 check)
	const existing = await db.select().from(eternals).where(and(eq(eternals.userId, userId), eq(eternals.name, name))).get();
	if (!existing) {
		return apiError(404, 'NOT_FOUND', `Eternal with name "${name}" not found.`);
	}

	const body = await readJson(request);
	const result = v.safeParse(EternalUpdateSchema, body);

	if (!result.success) {
		return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);
	}

	const fields = result.output;
	const now = Date.now();
	const revenantWeapon = fields.revenant_weapon ?? fields.domain_weapon;
	const revenantWeaponFlb = fields.revenant_weapon_flb ?? fields.domain_weapon_flb;

	const insertValues = {
		userId,
		name,
		obtained: fields.obtained !== undefined ? (fields.obtained ? 1 : 0) : existing.obtained,
		uncapStage: fields.uncap_stage !== undefined ? fields.uncap_stage : existing.uncapStage,
		revenantWeapon: revenantWeapon !== undefined ? (revenantWeapon ? 1 : 0) : existing.revenantWeapon,
		revenantWeaponFlb: revenantWeaponFlb !== undefined ? (revenantWeaponFlb ? 1 : 0) : existing.revenantWeaponFlb,
		transcendenceStage: fields.transcendence_stage !== undefined ? fields.transcendence_stage : existing.transcendenceStage,
		updatedAt: now
	};

	const updateValues: Record<string, any> = {
		updatedAt: now
	};
	if (fields.obtained !== undefined) updateValues.obtained = fields.obtained ? 1 : 0;
	if (fields.uncap_stage !== undefined) updateValues.uncapStage = fields.uncap_stage;
	if (revenantWeapon !== undefined) updateValues.revenantWeapon = revenantWeapon ? 1 : 0;
	if (revenantWeaponFlb !== undefined) updateValues.revenantWeaponFlb = revenantWeaponFlb ? 1 : 0;
	if (fields.transcendence_stage !== undefined) updateValues.transcendenceStage = fields.transcendence_stage;

	await db
		.insert(eternals)
		.values(insertValues)
		.onConflictDoUpdate({
			target: [eternals.userId, eternals.name],
			set: updateValues
		});

	const updated = await db.select().from(eternals).where(and(eq(eternals.userId, userId), eq(eternals.name, name))).get();
	return apiOk(_serializeEternalRow(updated!));
};
