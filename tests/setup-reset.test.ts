import { describe, it, expect, beforeEach } from 'bun:test';
import { createTestDb, seedTestUser, seedProgressionRows, TEST_USER_ID, OTHER_USER_ID } from './helpers/test-db';
import { resetUserData, createSimpleAccountForUser } from '../src/lib/server/services/backup-service';
import { eq } from 'drizzle-orm';
import { 
	users, characterOwnership, weaponCopies, summonCopies, grids, gridWeapons, gridSummons, 
	teams, teamCharacters, accountProfile, uniteAndFight, eternals, evokers, sandboxZones, proudQuests,
	characters, weapons, summons
} from '../schema';

let db: ReturnType<typeof createTestDb>;

describe('Setup Reset Utilities (Phase 5)', () => {
	beforeEach(async () => {
		db = createTestDb();
		await seedTestUser(db, TEST_USER_ID);
		await seedTestUser(db, OTHER_USER_ID);
		
		// Insert required registry entries for tests
		await db.insert(characters).values([
			{ id: 1001, name: 'Yurius', element: 'Wind', version: 'Standard' },
			{ id: 1002, name: 'Narmaya (Grand)', element: 'Wind', version: 'Grand' },
		]);
		await db.insert(weapons).values([
			{ id: 2001, name: 'Joyeuse', element: 'Wind', type: 'Sword', series: 'Other' },
			{ id: 2002, name: 'Staff of Repudiation', element: 'Wind', type: 'Staff', series: 'Dark Opus' },
		]);
		await db.insert(summons).values([
			{ id: 3001, name: 'Tiamat Omega', element: 'Wind', series: 'Omega' },
		]);
		
		// Insert some initial data for user
		await db.insert(accountProfile).values({ userId: TEST_USER_ID, rank: 250, defaultMcClass: 'Paladin', hardModeUnlocked: 1, updatedAt: Date.now() });
		await db.insert(uniteAndFight).values({ userId: TEST_USER_ID, tier: 'Tier 1', updatedAt: Date.now() });
		await db.insert(eternals).values({ userId: TEST_USER_ID, name: 'Seox', obtained: 1, uncapStage: 5, transcendenceStage: 5, updatedAt: Date.now() });
		await db.insert(evokers).values({ userId: TEST_USER_ID, name: 'Caim', obtained: 1, uncapStage: 5, providenceKeyStage: 4, updatedAt: Date.now() });
		
		await db.insert(characterOwnership).values({ userId: TEST_USER_ID, characterId: 1001, isOwned: true, updatedAt: Date.now() });
		
		const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Test Grid', element: 'Wind', category: 'FA', updatedAt: Date.now() }).returning({ id: grids.id });
		
		const [team] = await db.insert(teams).values({ userId: TEST_USER_ID, name: 'Test Team', element: 'Wind', type: 'FA', mcClass: 'Paladin', gridId: grid.id, updatedAt: Date.now() }).returning({ id: teams.id });
		
		// Insert data for User B to ensure isolation
		await db.insert(accountProfile).values({ userId: OTHER_USER_ID, rank: 150, defaultMcClass: 'Lumberjack', hardModeUnlocked: 0, updatedAt: Date.now() });
		await db.insert(characterOwnership).values({ userId: OTHER_USER_ID, characterId: 1001, isOwned: true, updatedAt: Date.now() });
	});

	describe('resetUserData', () => {
		it('clears all user-owned rows for userId', async () => {
			await resetUserData(db as any, TEST_USER_ID);
			
			const ownerships = await db.select().from(characterOwnership).where(eq(characterOwnership.userId, TEST_USER_ID));
			expect(ownerships).toBeEmpty();
			
			const userGrids = await db.select().from(grids).where(eq(grids.userId, TEST_USER_ID));
			expect(userGrids).toBeEmpty();
			
			const userTeams = await db.select().from(teams).where(eq(teams.userId, TEST_USER_ID));
			expect(userTeams).toBeEmpty();
		});

		it('does not affect rows owned by a different user', async () => {
			await resetUserData(db as any, TEST_USER_ID);
			
			const userBProfile = await db.select().from(accountProfile).where(eq(accountProfile.userId, OTHER_USER_ID)).get();
			expect(userBProfile?.rank).toBe(150);
			expect(userBProfile?.defaultMcClass).toBe('Lumberjack');
			
			const userBOwnerships = await db.select().from(characterOwnership).where(eq(characterOwnership.userId, OTHER_USER_ID));
			expect(userBOwnerships).toHaveLength(1);
		});

		it('singleton tables are reset to defaults, not deleted', async () => {
			await resetUserData(db as any, TEST_USER_ID);
			
			const profile = await db.select().from(accountProfile).where(eq(accountProfile.userId, TEST_USER_ID)).get();
			expect(profile).toBeDefined();
			expect(profile?.rank).toBeNull();
			expect(profile?.defaultMcClass).toBeNull();
			expect(profile?.hardModeUnlocked).toBe(0);
			
			const unf = await db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, TEST_USER_ID)).get();
			expect(unf).toBeDefined();
			expect(unf?.tier).toBeNull();
			
			const eternal = await db.select().from(eternals).where(eq(eternals.userId, TEST_USER_ID)).get();
			expect(eternal).toBeDefined();
			expect(eternal?.obtained).toBe(0);
			expect(eternal?.uncapStage).toBe(0);
			expect(eternal?.transcendenceStage).toBe(0);
			
			const evoker = await db.select().from(evokers).where(eq(evokers.userId, TEST_USER_ID)).get();
			expect(evoker).toBeDefined();
			expect(evoker?.obtained).toBe(0);
			expect(evoker?.uncapStage).toBe(0);
			expect(evoker?.providenceKeyStage).toBe(0);
		});
		
		it('is idempotent and can be called twice', async () => {
			await resetUserData(db as any, TEST_USER_ID);
			await resetUserData(db as any, TEST_USER_ID);
			
			const profile = await db.select().from(accountProfile).where(eq(accountProfile.userId, TEST_USER_ID)).get();
			expect(profile).toBeDefined();
			expect(profile?.rank).toBeNull();
		});
	});

	describe('createSimpleAccountForUser', () => {
		it('seeds starter profile', async () => {
			await createSimpleAccountForUser(db as any, TEST_USER_ID);
			
			const profile = await db.select().from(accountProfile).where(eq(accountProfile.userId, TEST_USER_ID)).get();
			expect(profile).toBeDefined();
			expect(profile?.rank).toBe(120);
			expect(profile?.defaultMcClass).toBe('Relic Buster');
			expect(profile?.hardModeUnlocked).toBe(1);
		});

		it('seeds owned characters using name-based lookup', async () => {
			await createSimpleAccountForUser(db as any, TEST_USER_ID);
			
			const ownerships = await db.select().from(characterOwnership).where(eq(characterOwnership.userId, TEST_USER_ID));
			expect(ownerships).toHaveLength(2);
			expect(ownerships[0].isOwned).toBe(true);
			expect(ownerships[1].isOwned).toBe(true);
		});

		it('creates weapon and summon copies and grids correctly linked', async () => {
			await createSimpleAccountForUser(db as any, TEST_USER_ID);
			
			const wCopies = await db.select().from(weaponCopies).where(eq(weaponCopies.userId, TEST_USER_ID));
			expect(wCopies).toHaveLength(2); // Joyeuse and Tiamat Bolt
			
			const sCopies = await db.select().from(summonCopies).where(eq(summonCopies.userId, TEST_USER_ID));
			expect(sCopies).toHaveLength(1); // Tiamat Omega
			
			const userGrids = await db.select().from(grids).where(eq(grids.userId, TEST_USER_ID));
			expect(userGrids).toHaveLength(1);
			expect(userGrids[0].name).toBe('Wind Omega Starter Grid');
			
			const gWeapons = await db.select().from(gridWeapons).where(eq(gridWeapons.gridId, userGrids[0].id));
			expect(gWeapons).toHaveLength(2);
			
			const gSummons = await db.select().from(gridSummons).where(eq(gridSummons.gridId, userGrids[0].id));
			expect(gSummons).toHaveLength(2);
			
			const userTeams = await db.select().from(teams).where(eq(teams.userId, TEST_USER_ID));
			expect(userTeams).toHaveLength(1);
			expect(userTeams[0].gridId).toBe(userGrids[0].id);
			
			const tCharacters = await db.select().from(teamCharacters).where(eq(teamCharacters.teamId, userTeams[0].id));
			expect(tCharacters).toHaveLength(2);
		});
		
		it('throws loudly if a registry item is not found', async () => {
			await db.delete(weapons).where(eq(weapons.name, 'Joyeuse'));
			expect(createSimpleAccountForUser(db as any, TEST_USER_ID)).rejects.toThrow('Weapon not found in registry: Joyeuse');
		});
	});
});
