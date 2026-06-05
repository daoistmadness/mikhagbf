import { eq } from 'drizzle-orm';
import type { AppDb } from '$lib/db';
import { accountProfile, uniteAndFight, eternals, evokers, proudQuests, sandboxZones } from '../../../../schema';
import { ETERNAL_NAMES, EVOKER_NAMES, PROUD_QUEST_NAMES, SANDBOX_ZONE_ROWS } from '../progression-constants';

export async function seedNewUser(db: AppDb, userId: string) {
	const statements = [
		db.insert(accountProfile).values({ userId }).onConflictDoNothing(),
		db.insert(uniteAndFight).values({ userId }).onConflictDoNothing(),
		db.insert(eternals).values(ETERNAL_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing(),
		db.insert(evokers).values(EVOKER_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing(),
		db.insert(sandboxZones).values(SANDBOX_ZONE_ROWS.map((row) => ({ userId, ...row }))).onConflictDoNothing(),
		db.insert(proudQuests).values(PROUD_QUEST_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing()
	];

	// D1 supports db.batch() for atomicity, but the bun-sqlite test runner might not
	if (typeof (db as any).batch === 'function') {
		await (db as any).batch(statements as any);
	} else {
		for (const stmt of statements) {
			await stmt;
		}
	}
}

export async function ensureProgressionSeeded(db: AppDb, userId: string) {
	const hasSandbox = await db
		.select({ id: sandboxZones.id })
		.from(sandboxZones)
		.where(eq(sandboxZones.userId, userId))
		.limit(1)
		.get();

	const hasProud = await db
		.select({ id: proudQuests.id })
		.from(proudQuests)
		.where(eq(proudQuests.userId, userId))
		.limit(1)
		.get();

	const statements = [];
	if (!hasSandbox) {
		statements.push(
			db.insert(sandboxZones).values(SANDBOX_ZONE_ROWS.map((row) => ({ userId, ...row }))).onConflictDoNothing()
		);
	}
	if (!hasProud) {
		statements.push(
			db.insert(proudQuests).values(PROUD_QUEST_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing()
		);
	}

	if (statements.length > 0) {
		if (typeof (db as any).batch === 'function') {
			await (db as any).batch(statements as any);
		} else {
			for (const stmt of statements) {
				await stmt;
			}
		}
	}
}
