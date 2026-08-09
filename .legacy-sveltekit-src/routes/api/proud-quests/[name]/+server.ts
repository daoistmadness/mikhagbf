// +server.ts
// PUT /api/proud-quests/[name] — upsert cleared status for one Proud mode island
// Tech Stack: SvelteKit / Cloudflare D1 / Drizzle ORM / Valibot

import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import * as v from 'valibot';
import { and, eq } from 'drizzle-orm';
import { proudQuests } from '../../../../../schema';
import { _serializeProudQuestRow } from '../+server';
import { ensureProgressionSeeded } from '$lib/server/services/registration-service';

// Note: Keep ProudQuestUpdateSchema unexported. SvelteKit endpoint route files (+server.ts)
// strictly validate named exports; exporting non-handler utilities will break the build.
const ProudQuestUpdateSchema = v.object({
	cleared: v.optional(v.boolean())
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

	await ensureProgressionSeeded(db, userId);
	const existing = await db.select().from(proudQuests).where(and(eq(proudQuests.userId, userId), eq(proudQuests.name, name))).get();
	if (!existing) {
		return apiError(404, 'NOT_FOUND', `Proud quest "${name}" not found.`);
	}

	const body = await readJson(request);
	const result = v.safeParse(ProudQuestUpdateSchema, body);

	if (!result.success) {
		return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);
	}

	const fields = result.output;
	const now = Date.now();

	const insertValues = {
		userId,
		name,
		cleared: fields.cleared !== undefined ? (fields.cleared ? 1 : 0) : existing.cleared,
		updatedAt: now
	};

	const updateValues: Record<string, unknown> = { updatedAt: now };
	if (fields.cleared !== undefined) updateValues.cleared = fields.cleared ? 1 : 0;

	await db
		.insert(proudQuests)
		.values(insertValues)
		.onConflictDoUpdate({
			target: [proudQuests.userId, proudQuests.name],
			set: updateValues
		});

	const updated = await db.select().from(proudQuests).where(and(eq(proudQuests.userId, userId), eq(proudQuests.name, name))).get();
	return apiOk(_serializeProudQuestRow(updated!));
};
