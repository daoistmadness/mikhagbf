import { type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { eq } from 'drizzle-orm';
import { evokers } from '../../../../schema';

type EvokerSelect = typeof evokers.$inferSelect;

export function _serializeEvokerRow(row: EvokerSelect) {
	return {
		name: row.name,
		obtained: Boolean(row.obtained),
		uncap_stage: row.uncapStage,
		sephira_domain: Boolean(row.sephiraDomain),
		nwf_weapon_stage: row.nwfWeaponStage,
		domain_summon: Boolean(row.sephiraDomain),
		providence_key_stage: row.nwfWeaponStage,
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
	const rows = await db.select().from(evokers).where(eq(evokers.userId, userId)).orderBy(evokers.id).all();
	return apiOk(rows.map(_serializeEvokerRow));
};
