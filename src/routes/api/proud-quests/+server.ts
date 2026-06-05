// +server.ts
// GET /api/proud-quests — return all Proud mode island clear status rows
// Tech Stack: SvelteKit / Cloudflare D1 / Drizzle ORM

import { type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { eq } from 'drizzle-orm';
import { proudQuests } from '../../../../schema';
import { ensureProgressionSeeded } from '$lib/server/services/registration-service';

type ProudQuestSelect = typeof proudQuests.$inferSelect;

export function _serializeProudQuestRow(row: ProudQuestSelect) {
	return {
		name: row.name,
		cleared: Boolean(row.cleared),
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
	await ensureProgressionSeeded(db, userId);
	const rows = await db.select().from(proudQuests).where(eq(proudQuests.userId, userId)).orderBy(proudQuests.id).all();
	return apiOk(rows.map(_serializeProudQuestRow));
};
