import { type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { eq } from 'drizzle-orm';
import { eternals } from '../../../../schema';

type EternalSelect = typeof eternals.$inferSelect;

export function _serializeEternalRow(row: EternalSelect) {
	return {
		name: row.name,
		obtained: Boolean(row.obtained),
		uncap_stage: row.uncapStage,
		revenant_weapon: Boolean(row.revenantWeapon),
		revenant_weapon_flb: Boolean(row.revenantWeaponFlb),
		domain_weapon: Boolean(row.revenantWeapon),
		domain_weapon_flb: Boolean(row.revenantWeaponFlb),
		transcendence_stage: row.transcendenceStage,
		updated_at: row.updatedAt
	};
}

export const GET: RequestHandler = async ({ platform, locals }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	const db = getDb(env);
	const userId = locals.user!.id;
	const rows = await db.select().from(eternals).where(eq(eternals.userId, userId)).orderBy(eternals.id).all();
	return apiOk(rows.map(_serializeEternalRow));
};
