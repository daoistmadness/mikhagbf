import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import {
	characterOwnership,
	characters,
	eternals,
	evokers,
	grids,
	gridSummons,
	gridWeapons,
	proudQuests,
	sandboxZones,
	summonCopies,
	summons,
	teamCharacters,
	teams,
	users,
	weaponCopies,
	weapons
} from '../../schema';

import { ETERNAL_NAMES, EVOKER_NAMES } from '../../src/lib/server/progression-constants';

export type TestDb = ReturnType<typeof createTestDb>;
export const TEST_USER_ID = 'test-user-00000000-0000-4000-8000-000000000001';
export const OTHER_USER_ID = 'test-user-00000000-0000-4000-8000-000000000002';

const SANDBOX_ZONE_ROWS = [
	{ name: 'Zone Mundus', element: 'Fire' as const },
	{ name: 'Zone Replicard', element: 'Water' as const },
	{ name: 'Zone Eletio', element: 'Earth' as const },
	{ name: 'Zone Faym', element: 'Wind' as const },
	{ name: 'Zone Liber', element: 'Light' as const },
	{ name: 'Zone Corruption', element: 'Dark' as const }
];
const PROUD_QUEST_NAMES = ['Fire Proud', 'Water Proud', 'Earth Proud', 'Wind Proud', 'Light Proud', 'Dark Proud'];

export function createTestDb() {
	const sqlite = new Database(':memory:');
	sqlite.run('PRAGMA foreign_keys = ON');

	const migrationsDir = join(process.cwd(), 'migrations');
	const migrationFiles = readdirSync(migrationsDir)
		.filter((file) => file.endsWith('.sql'))
		.sort();

	for (const file of migrationFiles) {
		const sql = readFileSync(join(migrationsDir, file), 'utf8');
		for (const statement of sql.split('--> statement-breakpoint')) {
			const trimmed = statement.trim();
			if (trimmed) sqlite.run(trimmed);
		}
	}

	return drizzle(sqlite);
}

export async function seedTestUser(db: ReturnType<typeof drizzle>, userId = TEST_USER_ID) {
	const now = Date.now();
	await db
		.insert(users)
		.values({
			id: userId,
			tokenHash: `token-hash-${userId}`,
			pinHash: `pin-hash-${userId}`,
			pinSet: true,
			createdAt: now,
			updatedAt: now
		})
		.onConflictDoNothing();
}

export async function seedProgressionRows(db: ReturnType<typeof drizzle>, userId = TEST_USER_ID) {
	await seedTestUser(db, userId);
	await db.insert(eternals).values(ETERNAL_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing();
	await db.insert(evokers).values(EVOKER_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing();
	await db.insert(sandboxZones).values(SANDBOX_ZONE_ROWS.map((row) => ({ userId, ...row }))).onConflictDoNothing();
	await db.insert(proudQuests).values(PROUD_QUEST_NAMES.map((name) => ({ userId, name }))).onConflictDoNothing();
}

export async function seedCoreRoster(db: ReturnType<typeof drizzle>, userId = TEST_USER_ID) {
	await seedProgressionRows(db, userId);

	const characterRows: (typeof characters.$inferInsert)[] = [
		{ name: 'Percival', element: 'Fire', version: 'Standard' },
		{ name: 'Zeta', element: 'Fire', version: 'Standard' },
		{ name: 'Anila', element: 'Fire', version: 'Standard' },
		{ name: 'Alexiel (Grand)', element: 'Earth', version: 'Grand' },
		{ name: 'Alexiel (Summer)', element: 'Earth', version: 'Summer' }
	];
	const [percival, zeta, anila, alexielGrand, alexielSummer] = await db
		.insert(characters)
		.values(characterRows)
		.returning();

	await db.insert(characterOwnership).values([
		{ userId, characterId: percival.id, isOwned: true, notes: 'owned attacker' },
		{ userId, characterId: zeta.id, isOwned: true },
		{ userId, characterId: alexielGrand.id, isOwned: true }
	]);

	const weaponRows: (typeof weapons.$inferInsert)[] = [
		{ name: 'Colossus Cane Omega', element: 'Fire', type: 'Staff', series: 'Omega', isHighlanderEligible: true },
		{ name: 'Wilnas Finger', element: 'Fire', type: 'Melee', series: 'Other', isHighlanderEligible: true },
		{ name: 'Al-Abad', element: 'Fire', type: 'Gun', series: 'Other', isHighlanderEligible: true },
		{ name: 'Yggdrasil Sword Omega', element: 'Earth', type: 'Sword', series: 'Omega', isHighlanderEligible: true }
	];
	const [cane, wilnasFinger, alAbad, yggSword] = await db
		.insert(weapons)
		.values(weaponRows)
		.returning();

	await db.insert(weaponCopies).values([
		{ userId, weaponId: cane.id, stars: 5, quantity: 2, awakeningType: 'Attack', awakeningLevel: 4, transcendenceLevel: 3, notes: 'farmable' },
		{ userId, weaponId: wilnasFinger.id, stars: 4, quantity: 1, awakeningType: 'None', awakeningLevel: 0 },
		{ userId, weaponId: alAbad.id, stars: 4, quantity: 1, awakeningType: 'Special', awakeningLevel: 3 }
	]);

	const summonRows: (typeof summons.$inferInsert)[] = [
		{ name: 'Colossus Omega', element: 'Fire', series: 'Omega' },
		{ name: 'Micheal', element: 'Fire', series: 'Archangel' },
		{ name: 'Sun', element: 'Fire', series: 'Other' },
		{ name: 'Yggdrasil Omega', element: 'Earth', series: 'Omega' }
	];
	const [colossus, michael, sun, yggdrasil] = await db
		.insert(summons)
		.values(summonRows)
		.returning();

	await db.insert(summonCopies).values([
		{ userId, summonId: colossus.id, stars: 5, quantity: 1, transcendenceLevel: 2 },
		{ userId, summonId: michael.id, stars: 4, quantity: 1 },
		{ userId, summonId: sun.id, stars: 5, quantity: 1 }
	]);

	const [fireGrid] = await db
		.insert(grids)
		.values({
			userId,
			name: 'QA Fire Grid',
			element: 'Fire',
			category: 'FA',
			highlanderEnabled: false,
			highlanderReason: null
		})
		.returning();

	await db.insert(gridWeapons).values([
		{ gridId: fireGrid.id, slotType: 'mainhand', slotIndex: 0, weaponId: cane.id, stars: 5, transcendenceLevel: 3 },
		{ gridId: fireGrid.id, slotType: 'basic', slotIndex: 0, weaponId: wilnasFinger.id, stars: 4, augmentation: 'Pendulum of Strength' },
		{ gridId: fireGrid.id, slotType: 'extra', slotIndex: 0, weaponId: alAbad.id, stars: 4 }
	]);

	await db.insert(gridSummons).values([
		{ gridId: fireGrid.id, slotType: 'main', slotIndex: 0, summonId: colossus.id, stars: 5, transcendenceLevel: 2 },
		{ gridId: fireGrid.id, slotType: 'sub', slotIndex: 0, summonId: michael.id, stars: 4 },
		{ gridId: fireGrid.id, slotType: 'sub_aura', slotIndex: 0, summonId: sun.id, stars: 5 }
	]);

	const [fireTeam] = await db
		.insert(teams)
		.values({
			userId,
			name: 'QA Fire FA',
			element: 'Fire',
			type: 'FA',
			mcClass: 'Relic Buster',
			mcSkills: ['Tactical Shield', 'Limit Burst', ''],
			mcNotes: 'FA notes',
			mainhandNote: 'Use Colossus Cane',
			gridId: fireGrid.id,
			notes: 'team notes'
		})
		.returning();

	await db.insert(teamCharacters).values([
		{ teamId: fireTeam.id, characterId: percival.id, slotIndex: 0, isEssential: true },
		{ teamId: fireTeam.id, characterId: zeta.id, slotIndex: 1, isEssential: false },
		{ teamId: fireTeam.id, characterId: anila.id, slotIndex: 3, isEssential: false }
	]);

	return {
		characters: { percival, zeta, anila, alexielGrand, alexielSummer },
		weapons: { cane, wilnasFinger, alAbad, yggSword },
		summons: { colossus, michael, sun, yggdrasil },
		grids: { fireGrid },
		teams: { fireTeam }
	};
}
