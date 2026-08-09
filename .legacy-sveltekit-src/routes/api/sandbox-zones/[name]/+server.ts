// +server.ts
// PUT /api/sandbox-zones/[name] — upsert progression fields for one Replicard Sandbox zone
// Tech Stack: SvelteKit / Cloudflare D1 / Drizzle ORM / Valibot

import type { RequestHandler } from './$types';
import { getDb } from '$lib/db';
import { apiError, apiOk } from '$lib/server/api-response';
import * as v from 'valibot';
import { and, eq } from 'drizzle-orm';
import { sandboxZones } from '../../../../../schema';
import { _serializeSandboxZoneRow } from '../+server';
import { ensureProgressionSeeded } from '$lib/server/services/registration-service';

// Note: Keep SandboxZoneUpdateSchema unexported. SvelteKit endpoint route files (+server.ts)
// strictly validate named exports; exporting non-handler utilities will break the build.
const SandboxZoneUpdateSchema = v.object({
	unlocked: v.optional(v.boolean()),
	boss_cleared: v.optional(v.boolean()),
	host_materials_farmed: v.optional(v.boolean())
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
	const existing = await db.select().from(sandboxZones).where(and(eq(sandboxZones.userId, userId), eq(sandboxZones.name, name))).get();
	if (!existing) {
		return apiError(404, 'NOT_FOUND', `Sandbox zone "${name}" not found.`);
	}

	const body = await readJson(request);
	const result = v.safeParse(SandboxZoneUpdateSchema, body);

	if (!result.success) {
		return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);
	}

	const fields = result.output;
	const now = Date.now();

	const insertValues = {
		userId,
		name,
		element: existing.element,
		unlocked: fields.unlocked !== undefined ? (fields.unlocked ? 1 : 0) : existing.unlocked,
		bossCleared: fields.boss_cleared !== undefined ? (fields.boss_cleared ? 1 : 0) : existing.bossCleared,
		hostMaterialsFarmed: fields.host_materials_farmed !== undefined ? (fields.host_materials_farmed ? 1 : 0) : existing.hostMaterialsFarmed,
		updatedAt: now
	};

	const updateValues: Record<string, unknown> = { updatedAt: now };
	if (fields.unlocked !== undefined) updateValues.unlocked = fields.unlocked ? 1 : 0;
	if (fields.boss_cleared !== undefined) updateValues.bossCleared = fields.boss_cleared ? 1 : 0;
	if (fields.host_materials_farmed !== undefined) updateValues.hostMaterialsFarmed = fields.host_materials_farmed ? 1 : 0;

	await db
		.insert(sandboxZones)
		.values(insertValues)
		.onConflictDoUpdate({
			target: [sandboxZones.userId, sandboxZones.name],
			set: updateValues
		});

	const updated = await db.select().from(sandboxZones).where(and(eq(sandboxZones.userId, userId), eq(sandboxZones.name, name))).get();
	return apiOk(_serializeSandboxZoneRow(updated!));
};
