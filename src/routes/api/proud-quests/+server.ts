// +server.ts
// GET /api/proud-quests — return all Proud mode island clear status rows
// Tech Stack: SvelteKit / Cloudflare D1 / Drizzle ORM

import { type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { proudQuests } from '../../../../schema';

type ProudQuestSelect = typeof proudQuests.$inferSelect;

export function _serializeProudQuestRow(row: ProudQuestSelect) {
	return {
		name: row.name,
		cleared: Boolean(row.cleared),
		updated_at: row.updatedAt
	};
}

export const GET: RequestHandler = async ({ platform }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	const db = getDb(env);
	const rows = await db.select().from(proudQuests).orderBy(proudQuests.id).all();
	return apiOk(rows.map(_serializeProudQuestRow));
};
