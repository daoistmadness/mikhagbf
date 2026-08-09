// +server.ts
// GET /api/sandbox-zones — return all Replicard Sandbox zone progression rows
// Tech Stack: SvelteKit / Cloudflare D1 / Drizzle ORM

import { type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import { eq } from 'drizzle-orm';
import { sandboxZones } from '../../../../schema';
import { ensureProgressionSeeded } from '$lib/server/services/registration-service';

type SandboxZoneSelect = typeof sandboxZones.$inferSelect;

export function _serializeSandboxZoneRow(row: SandboxZoneSelect) {
	return {
		name: row.name,
		element: row.element,
		unlocked: Boolean(row.unlocked),
		boss_cleared: Boolean(row.bossCleared),
		host_materials_farmed: Boolean(row.hostMaterialsFarmed),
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
	const rows = await db.select().from(sandboxZones).where(eq(sandboxZones.userId, userId)).orderBy(sandboxZones.id).all();
	return apiOk(rows.map(_serializeSandboxZoneRow));
};
