import { describe, expect, test } from 'bun:test';
import { and, count, eq } from 'drizzle-orm';
import {
	eternals,
	gridWeapons,
	grids,
	users,
	weaponCopies
} from '../schema';
import {
	OTHER_USER_ID,
	TEST_USER_ID,
	createTestDb,
	seedCoreRoster,
	seedTestUser
} from './helpers/test-db';
import { buildRosterExport } from '../src/lib/server/services/export-service';

describe('multi-tenant user-owned data isolation', () => {
	test('Eternals uniqueness is per user and duplicate names are rejected within one user', async () => {
		const db = createTestDb();
		await seedTestUser(db, TEST_USER_ID);
		await seedTestUser(db, OTHER_USER_ID);

		await db.insert(eternals).values({ userId: TEST_USER_ID, name: 'Seox' });
		await db.insert(eternals).values({ userId: OTHER_USER_ID, name: 'Seox' });

		expect(() => {
			db.insert(eternals).values({ userId: TEST_USER_ID, name: 'Seox' }).run();
		}).toThrow();
	});

	test('deleting one user cascades their owned rows while preserving another user', async () => {
		const db = createTestDb();
		const seeded = await seedCoreRoster(db, TEST_USER_ID);
		await seedTestUser(db, OTHER_USER_ID);

		await db.insert(weaponCopies).values({
			userId: OTHER_USER_ID,
			weaponId: seeded.weapons.cane.id,
			stars: 5,
			quantity: 1
		});
		const [otherGrid] = await db
			.insert(grids)
			.values({
				userId: OTHER_USER_ID,
				name: 'Other Fire Grid',
				element: 'Fire',
				category: 'Manual'
			})
			.returning();
		await db.insert(gridWeapons).values({
			gridId: otherGrid.id,
			slotType: 'basic',
			slotIndex: 0,
			weaponId: seeded.weapons.cane.id,
			stars: 5
		});

		await db.delete(users).where(eq(users.id, TEST_USER_ID));

		const userACopies = await db
			.select({ count: count() })
			.from(weaponCopies)
			.where(eq(weaponCopies.userId, TEST_USER_ID))
			.get();
		const userBCopies = await db
			.select({ count: count() })
			.from(weaponCopies)
			.where(eq(weaponCopies.userId, OTHER_USER_ID))
			.get();
		const userAGrids = await db
			.select({ count: count() })
			.from(grids)
			.where(eq(grids.userId, TEST_USER_ID))
			.get();
		const otherGridSlots = await db
			.select({ count: count() })
			.from(gridWeapons)
			.where(eq(gridWeapons.gridId, otherGrid.id))
			.get();

		expect(userACopies?.count).toBe(0);
		expect(userBCopies?.count).toBe(1);
		expect(userAGrids?.count).toBe(0);
		expect(otherGridSlots?.count).toBe(1);
	});

	test('roster export includes only the requesting user copy and grid state', async () => {
		const db = createTestDb();
		const seeded = await seedCoreRoster(db, TEST_USER_ID);
		await seedTestUser(db, OTHER_USER_ID);

		await db.insert(weaponCopies).values({
			userId: OTHER_USER_ID,
			weaponId: seeded.weapons.yggSword.id,
			stars: 4,
			quantity: 1
		});
		await db.insert(grids).values({
			userId: OTHER_USER_ID,
			name: 'Other Earth Grid',
			element: 'Earth',
			category: 'Manual'
		});

		const userAExport = await buildRosterExport(db as any, TEST_USER_ID);
		const userBExport = await buildRosterExport(db as any, OTHER_USER_ID);

		expect(userAExport.grids.Fire.map((grid: any) => grid.name)).toContain('QA Fire Grid');
		expect(userAExport.grids.Earth ?? []).toHaveLength(0);
		expect(userAExport.weapons.map((weapon: any) => weapon.name)).not.toContain('Yggdrasil Sword Omega');

		expect(userBExport.grids.Earth.map((grid: any) => grid.name)).toEqual(['Other Earth Grid']);
		expect(userBExport.grids.Fire ?? []).toHaveLength(0);
		expect(userBExport.weapons.map((weapon: any) => weapon.name)).toEqual(['Yggdrasil Sword Omega']);

		const leakedCopy = await db
			.select()
			.from(weaponCopies)
			.where(and(eq(weaponCopies.userId, TEST_USER_ID), eq(weaponCopies.weaponId, seeded.weapons.yggSword.id)))
			.get();
		expect(leakedCopy).toBeUndefined();
	});
});
