import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { createTestDb, seedCoreRoster, TEST_USER_ID } from './helpers/test-db';
import {
	buildElementCharactersExport,
	buildElementPackageExport,
	buildOwnedCharactersExport,
	buildRosterExport
} from '../src/lib/server/services/export-service';
import { characterOwnership, grids, gridWeapons, weaponCopies } from '../schema';

describe('export service contract', () => {
	test('default full export includes full character registry and owned-only weapon/summon registries', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildRosterExport(db as any, TEST_USER_ID);

		expect(exportPayload.meta.schema_version).toBe('2.2.0');
		expect(exportPayload.meta.export_type).toBe('full');
		expect(typeof exportPayload.meta.generated_at).toBe('number');
		expect(exportPayload.meta.notes).toContain('Complete roster export');

		expect(exportPayload.characters.map((character: any) => character.name)).toEqual(
			expect.arrayContaining(['Percival', 'Zeta', 'Anila', 'Alexiel (Grand)', 'Alexiel (Summer)'])
		);
		expect(exportPayload.characters.every((character: any) => 'is_owned' in character)).toBe(true);
		expect(exportPayload.characters.some((character: any) => 'createdAt' in character || 'updatedAt' in character)).toBe(false);

		expect(exportPayload.weapons.map((weapon: any) => weapon.name)).toEqual(
			expect.arrayContaining(['Colossus Cane Omega', 'Wilnas Finger', 'Al-Abad'])
		);
		expect(exportPayload.weapons.some((weapon: any) => weapon.name === 'Yggdrasil Sword Omega')).toBe(false);
		const cane = exportPayload.weapons.find((weapon: any) => weapon.name === 'Colossus Cane Omega');
		expect(cane.copies[0]).toMatchObject({
			stars: 5,
			transcendence_level: 3
		});
		expect(exportPayload.summons.map((summon: any) => summon.name)).toEqual(
			expect.arrayContaining(['Colossus Omega', 'Micheal', 'Sun'])
		);
		expect(exportPayload.summons.some((summon: any) => summon.name === 'Yggdrasil Omega')).toBe(false);
		const colossus = exportPayload.summons.find((summon: any) => summon.name === 'Colossus Omega');
		expect(colossus.copies[0]).toMatchObject({
			stars: 5,
			transcendence_level: 2
		});

		expect(exportPayload.summary.payload_stats).toMatchObject({
			characters: 5,
			owned_characters: 3,
			weapons_exported: 3,
			total_weapons_registry: 4,
			summons_exported: 3,
			total_summons_registry: 4
		});
		expect(exportPayload.summary.payload_stats.estimated_json_bytes).toBeGreaterThan(0);
	});

	test('include_unowned exports unowned weapon and summon registry rows while characters remain full registry', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildRosterExport(db as any, TEST_USER_ID, true);

		expect(exportPayload.characters).toHaveLength(5);
		expect(exportPayload.weapons.map((weapon: any) => weapon.name)).toContain('Yggdrasil Sword Omega');
		expect(exportPayload.summons.map((summon: any) => summon.name)).toContain('Yggdrasil Omega');
	});

	test('character QoL fields are consistent across character export scopes', async () => {
		const db = createTestDb();
		const seeded = await seedCoreRoster(db);
		const expectedPercival = {
			level: 100,
			awakening_type: 'Attack',
			awakening_level: 9,
			emp_notes: 'EMP priority notes',
			ring_earring_notes: 'ring and earring notes',
			role_tags: 'buffer, dispel',
			is_favorite: true
		};
		const expectedUnowned = {
			is_owned: false,
			level: 0,
			awakening_type: '',
			awakening_level: 0,
			emp_notes: '',
			ring_earring_notes: '',
			role_tags: '',
			is_favorite: false
		};

		await db
			.update(characterOwnership)
			.set({
				level: 100,
				awakeningType: 'Attack',
				awakeningLevel: 9,
				empNotes: 'EMP priority notes',
				ringEarringNotes: 'ring and earring notes',
				roleTags: 'buffer, dispel',
				isFavorite: true
			})
			.where(eq(characterOwnership.characterId, seeded.characters.percival.id));

		const fullExport = await buildRosterExport(db as any, TEST_USER_ID);
		const ownedCharactersExport = await buildOwnedCharactersExport(db as any, TEST_USER_ID);
		const elementCharactersExport = await buildElementCharactersExport(db as any, TEST_USER_ID, 'Fire');
		const elementPackageExport = await buildElementPackageExport(db as any, TEST_USER_ID, 'Fire');

		const fullPercival = fullExport.characters.find((character: any) => character.name === 'Percival');
		const ownedPercival = ownedCharactersExport.characters.Fire.find((character: any) => character.name === 'Percival');
		const elementPercival = elementCharactersExport.characters.find((character: any) => character.name === 'Percival');
		const packagePercival = elementPackageExport.characters.find((character: any) => character.name === 'Percival');

		expect(fullPercival).toMatchObject(expectedPercival);
		expect(ownedPercival).toMatchObject(expectedPercival);
		expect(elementPercival).toMatchObject(expectedPercival);
		expect(packagePercival).toMatchObject(expectedPercival);

		const fullAnila = fullExport.characters.find((character: any) => character.name === 'Anila');
		const elementAnila = elementCharactersExport.characters.find((character: any) => character.name === 'Anila');
		const packageAnila = elementPackageExport.characters.find((character: any) => character.name === 'Anila');

		expect(fullAnila).toMatchObject(expectedUnowned);
		expect(elementAnila).toMatchObject(expectedUnowned);
		expect(packageAnila).toMatchObject(expectedUnowned);
	});

	test('element package includes Fire roster, team, grid, and referenced grid assets only', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildElementPackageExport(db as any, TEST_USER_ID, 'Fire');

		expect(exportPayload.meta.export_type).toBe('element_package');
		expect(exportPayload.meta.element).toBe('Fire');
		expect(exportPayload.characters.every((character: any) => character.element === 'Fire')).toBe(true);
		expect(exportPayload.team.name).toBe('QA Fire FA');
		expect(exportPayload.grid?.name).toBe('QA Fire Grid');
		expect(exportPayload.grid?.weapons.mainhand[0]).toMatchObject({
			stars: 5,
			transcendence_level: 3,
			augmentation: null,
			weapon_copy_id: null,
			key_skill_2: null,
			key_skill_3: null
		});
		expect(exportPayload.grid?.weapons.basic[0]).toMatchObject({
			stars: 4,
			transcendence_level: 0,
			augmentation: 'Pendulum of Strength',
			weapon_copy_id: null,
			key_skill_2: null,
			key_skill_3: null
		});
		expect(exportPayload.grid?.weapons.extra[0]).toMatchObject({
			stars: 4,
			transcendence_level: 0,
			augmentation: null,
			weapon_copy_id: null,
			key_skill_2: null,
			key_skill_3: null
		});
		expect(exportPayload.grid?.summons.main[0]).toMatchObject({
			stars: 5,
			transcendence_level: 2,
			summon_copy_id: null
		});
		expect(exportPayload.referenced_weapons.map((weapon: any) => weapon.name)).toEqual(
			expect.arrayContaining(['Colossus Cane Omega', 'Wilnas Finger', 'Al-Abad'])
		);
		expect(exportPayload.referenced_weapons.map((weapon: any) => weapon.name)).not.toContain('Yggdrasil Sword Omega');
		expect(exportPayload.referenced_summons.map((summon: any) => summon.name)).toEqual(
			expect.arrayContaining(['Colossus Omega', 'Micheal', 'Sun'])
		);
		expect(exportPayload.referenced_summons.map((summon: any) => summon.name)).not.toContain('Yggdrasil Omega');
	});

	test('team export shape includes MC data and normalized character slot positions', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildRosterExport(db as any, TEST_USER_ID);
		const [team] = exportPayload.teams.Fire;

		expect(team).toMatchObject({
			name: 'QA Fire FA',
			is_complete: true,
			missing_setup: [],
			linked_grid_id: expect.any(Number),
			mc: {
				class: 'Relic Buster',
				skills: ['Tactical Shield', 'Limit Burst'],
				notes: 'FA notes',
				mainhand_note: 'Use Colossus Cane'
			}
		});
		expect(team.characters).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					slot_index: 0,
					position: 'frontline',
					character_name: 'Percival',
					element: 'Fire',
					is_essential: true,
					slot_role: 'Standard'
				}),
				expect.objectContaining({
					slot_index: 3,
					position: 'backline',
					character_name: 'Anila',
					element: 'Fire',
					slot_role: 'Standard'
				})
			])
		);
		expect(team.characters.every((character: any) => !('character' in character))).toBe(true);
	});

	test('Highlander export remains opt-in and ignores Mainhand duplicate names', async () => {
		const db = createTestDb();
		const seeded = await seedCoreRoster(db);

		let exportPayload = await buildRosterExport(db as any, TEST_USER_ID);
		let grid = exportPayload.grids.Fire.find((candidate: any) => candidate.id === seeded.grids.fireGrid.id);
		expect(grid.highlander).toEqual({ enabled: false });

		await db
			.update(grids)
			.set({ highlanderEnabled: true, highlanderReason: '  Caim optional  ' })
			.where(eq(grids.id, seeded.grids.fireGrid.id));
		await db
			.update(gridWeapons)
			.set({ weaponId: seeded.weapons.wilnasFinger.id })
			.where(eq(gridWeapons.slotType, 'mainhand'));

		exportPayload = await buildRosterExport(db as any, TEST_USER_ID);
		grid = exportPayload.grids.Fire.find((candidate: any) => candidate.id === seeded.grids.fireGrid.id);
		expect(grid.highlander).toMatchObject({
			enabled: true,
			reason: 'Caim optional',
			ready: true,
			duplicate_weapon_names: [],
			ignored_slots: ['mainhand']
		});

		await db.insert(weaponCopies).values({
			userId: TEST_USER_ID,
			weaponId: seeded.weapons.wilnasFinger.id,
			stars: 3,
			quantity: 1
		});
		await db.insert(gridWeapons).values({
			gridId: seeded.grids.fireGrid.id,
			slotType: 'basic',
			slotIndex: 1,
			weaponId: seeded.weapons.wilnasFinger.id,
			stars: 3
		});

		exportPayload = await buildRosterExport(db as any, TEST_USER_ID);
		grid = exportPayload.grids.Fire.find((candidate: any) => candidate.id === seeded.grids.fireGrid.id);
		expect(grid.highlander.ready).toBe(false);
		expect(grid.highlander.duplicate_weapon_names).toEqual(['Wilnas Finger']);
	});

	test('account profile behaves correctly with no row in database (Case A)', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildRosterExport(db as any, TEST_USER_ID);

		expect(exportPayload.meta.schema_version).toBe('2.2.0');
		expect(exportPayload).toHaveProperty('profile');
		expect(exportPayload.profile).toMatchObject({
			rank: null,
			default_mc_class: null,
			master_level: null,
			hard_mode_unlocked: false,
			notes: null
		});

		// Verify key ordering for progression blocks before readiness_summary.
		const keys = Object.keys(exportPayload);
		expect(keys[0]).toBe('meta');
		expect(keys[1]).toBe('profile');
		expect(keys[2]).toBe('unite_and_fight');
		expect(keys[3]).toBe('eternals');
		expect(keys[4]).toBe('evokers');
		expect(keys[5]).toBe('sandbox_zones');
		expect(keys[6]).toBe('proud_quests');
		expect(keys[7]).toBe('readiness_summary');

		expect(exportPayload.profile.derived).toMatchObject({
			total_owned_characters: expect.any(Number),
			total_owned_weapons: expect.any(Number),
			total_owned_summons: expect.any(Number),
			grids_configured: expect.any(Number),
			grids_empty: expect.any(Number),
			teams_complete: expect.any(Number),
			teams_incomplete: expect.any(Number)
		});
	});

	test('account profile behaves correctly with a fully populated row (Case B)', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		// Insert fully populated profile row
		const { accountProfile } = await import('../schema');
		await db.insert(accountProfile).values({
			userId: TEST_USER_ID,
			rank: 300,
			defaultMcClass: 'Lumberjack',
			masterLevel: 30,
			hardModeUnlocked: 1,
			notes: 'Main account, whale-adjacent',
			updatedAt: Date.now()
		});

		const exportPayload = await buildRosterExport(db as any, TEST_USER_ID);

		expect(exportPayload.meta.schema_version).toBe('2.2.0');
		expect(exportPayload.profile).toMatchObject({
			rank: 300,
			default_mc_class: 'Lumberjack',
			master_level: 30,
			hard_mode_unlocked: true,
			notes: 'Main account, whale-adjacent'
		});
	});

	test('profile.derived counts match exact export snapshot semantics (Case C)', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildRosterExport(db as any, TEST_USER_ID);

		const ownedCharactersFromExport = exportPayload.characters.filter((c: any) => c.is_owned).length;
		expect(exportPayload.profile.derived.total_owned_characters).toBe(ownedCharactersFromExport);

		const ownedWeaponsFromExport = exportPayload.weapons.filter((w: any) => w.is_owned).length;
		expect(exportPayload.profile.derived.total_owned_weapons).toBe(ownedWeaponsFromExport);

		const ownedSummonsFromExport = exportPayload.summons.filter((s: any) => s.is_owned).length;
		expect(exportPayload.profile.derived.total_owned_summons).toBe(ownedSummonsFromExport);

		const totalTeams = Object.values(exportPayload.teams).flat().length;
		const completeTeams = exportPayload.profile.derived.teams_complete;
		const incompleteTeams = exportPayload.profile.derived.teams_incomplete;
		expect(completeTeams + incompleteTeams).toBe(totalTeams);

		const totalGrids = Object.values(exportPayload.grids).flat().length;
		const configuredGrids = exportPayload.profile.derived.grids_configured;
		const emptyGrids = exportPayload.profile.derived.grids_empty;
		expect(configuredGrids + emptyGrids).toBe(totalGrids);
	});

	test('include_unowned=true does not inflate profile.derived owned counts (Case D)', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		// Fetch default export
		const defaultExport = await buildRosterExport(db as any, TEST_USER_ID);
		// Fetch with include_unowned=true
		const fullExport = await buildRosterExport(db as any, TEST_USER_ID, true);

		// Full export should have more weapons and summons exported
		expect(fullExport.weapons.length).toBeGreaterThan(defaultExport.weapons.length);
		expect(fullExport.summons.length).toBeGreaterThan(defaultExport.summons.length);

		// But owned weapons/summons counts must remain identical
		expect(fullExport.profile.derived.total_owned_weapons).toBe(defaultExport.profile.derived.total_owned_weapons);
		expect(fullExport.profile.derived.total_owned_summons).toBe(defaultExport.profile.derived.total_owned_summons);
	});

	test('Unite & Fight export integration (Cases G-K)', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		// Case G: Export always includes unite_and_fight key (Case H: null tier)
		let exportPayload = await buildRosterExport(db as any, TEST_USER_ID);
		expect(exportPayload.meta.schema_version).toBe('2.2.0');
		expect(exportPayload).toHaveProperty('unite_and_fight');
		expect(exportPayload.unite_and_fight).toEqual({
			tier: null
		});

		// Case I: Export reflects stored tier when row exists
		const { uniteAndFight } = await import('../schema');
		await db.insert(uniteAndFight).values({
			userId: TEST_USER_ID,
			tier: 'Nightmare',
			updatedAt: Date.now()
		});

		exportPayload = await buildRosterExport(db as any, TEST_USER_ID);
		expect(exportPayload.unite_and_fight).toEqual({
			tier: 'Nightmare'
		});

		// Case J: meta.schema_version is 2.2.0 for package export
		const pkgExport = await buildElementPackageExport(db as any, TEST_USER_ID, 'Fire');
		expect(pkgExport.meta.schema_version).toBe('2.2.0');

		// Case K: progression sections appear after profile and before readiness_summary in serialized key order
		const keys = Object.keys(exportPayload);
		const profileIndex = keys.indexOf('profile');
		const uniteIndex = keys.indexOf('unite_and_fight');
		const eternalsIndex = keys.indexOf('eternals');
		const evokersIndex = keys.indexOf('evokers');
		const sandboxIndex = keys.indexOf('sandbox_zones');
		const proudIndex = keys.indexOf('proud_quests');
		const readinessIndex = keys.indexOf('readiness_summary');
		expect(profileIndex).toBeGreaterThan(-1);
		expect(uniteIndex).toBe(profileIndex + 1);
		expect(eternalsIndex).toBe(uniteIndex + 1);
		expect(evokersIndex).toBe(eternalsIndex + 1);
		expect(sandboxIndex).toBe(evokersIndex + 1);
		expect(proudIndex).toBe(sandboxIndex + 1);
		expect(readinessIndex).toBe(proudIndex + 1);
	});

	test('Eternals & Evokers export integration', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const { eternals, evokers } = await import('../schema');

		// Set unique values in DB to verify correct mapping/serialization
		await db.update(eternals).set({
			obtained: 1,
			uncapStage: 5,
			revenantWeapon: 1,
			revenantWeaponFlb: 1,
			transcendenceStage: 535
		}).where(eq(eternals.name, 'Seox'));

		await db.update(evokers).set({
			obtained: 1,
			uncapStage: 4,
			sephiraDomain: 1,
			nwfWeaponStage: 2
		}).where(eq(evokers.name, 'Caim'));

		const exportPayload = await buildRosterExport(db as any, TEST_USER_ID);

		expect(exportPayload).toHaveProperty('eternals');
		expect(exportPayload).toHaveProperty('evokers');

		expect(exportPayload.eternals.length).toBe(10);
		expect(exportPayload.evokers.length).toBe(10);

		// Canonical seeded order check
		expect(exportPayload.eternals[0].name).toBe('Anre');
		expect(exportPayload.eternals[1].name).toBe('Tweyen');
		expect(exportPayload.eternals[9].name).toBe('Niyon');

		expect(exportPayload.evokers[0].name).toBe('Maria Theresa');
		expect(exportPayload.evokers[1].name).toBe('Caim');
		expect(exportPayload.evokers[9].name).toBe('Katzelia');

		// Boolean serialization check
		const seox = exportPayload.eternals.find((eternal) => eternal.name === 'Seox')!;
		expect(seox.obtained).toBe(true);
		expect(seox.revenant_weapon).toBe(true);
		expect(seox.revenant_weapon_flb).toBe(true);
		expect(seox.domain_weapon).toBe(true);
		expect(seox.domain_weapon_flb).toBe(true);
		expect(seox.transcendence_stage).toBe(535);

		const tweyen = exportPayload.eternals[1];
		expect(tweyen.obtained).toBe(false);
		expect(tweyen.revenant_weapon).toBe(false);
		expect(tweyen.domain_weapon).toBe(false);
		expect(tweyen.transcendence_stage).toBe(0);

		const caim = exportPayload.evokers.find((evoker) => evoker.name === 'Caim')!;
		expect(caim.obtained).toBe(true);
		expect(caim.uncap_stage).toBe(4);
		expect(caim.sephira_domain).toBe(true);
		expect(caim.nwf_weapon_stage).toBe(2);
		expect(caim.domain_summon).toBe(true);
		expect(caim.providence_key_stage).toBe(2);

		// Omissions check (no id or updated_at)
		expect(seox).not.toHaveProperty('id');
		expect(seox).not.toHaveProperty('updated_at');
		expect(caim).not.toHaveProperty('id');
		expect(caim).not.toHaveProperty('updated_at');
	});
});
