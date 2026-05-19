import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { createTestDb, seedCoreRoster } from './helpers/test-db';
import { buildElementPackageExport, buildRosterExport } from '../src/lib/server/services/export-service';
import { grids, gridWeapons, weaponCopies } from '../schema';

describe('export service contract', () => {
	test('default full export includes full character registry and owned-only weapon/summon registries', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildRosterExport(db as any);

		expect(exportPayload.meta.schema_version).toBe('1.0.0');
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

		const exportPayload = await buildRosterExport(db as any, true);

		expect(exportPayload.characters).toHaveLength(5);
		expect(exportPayload.weapons.map((weapon: any) => weapon.name)).toContain('Yggdrasil Sword Omega');
		expect(exportPayload.summons.map((summon: any) => summon.name)).toContain('Yggdrasil Omega');
	});

	test('element package includes Fire roster, team, grid, and referenced grid assets only', async () => {
		const db = createTestDb();
		await seedCoreRoster(db);

		const exportPayload = await buildElementPackageExport(db as any, 'Fire');

		expect(exportPayload.meta.export_type).toBe('element_package');
		expect(exportPayload.meta.element).toBe('Fire');
		expect(exportPayload.characters.every((character: any) => character.element === 'Fire')).toBe(true);
		expect(exportPayload.team.name).toBe('QA Fire FA');
		expect(exportPayload.grid?.name).toBe('QA Fire Grid');
		expect(exportPayload.grid?.weapons.mainhand[0]).toMatchObject({
			stars: 5,
			transcendence_level: 3,
			augmentation: null
		});
		expect(exportPayload.grid?.weapons.basic[0]).toMatchObject({
			stars: 4,
			transcendence_level: 0,
			augmentation: 'Pendulum of Strength'
		});
		expect(exportPayload.grid?.weapons.extra[0]).toMatchObject({
			stars: 4,
			transcendence_level: 0,
			augmentation: null
		});
		expect(exportPayload.grid?.summons.main[0]).toMatchObject({
			stars: 5,
			transcendence_level: 2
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

		const exportPayload = await buildRosterExport(db as any);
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
					is_essential: true
				}),
				expect.objectContaining({
					slot_index: 3,
					position: 'backline',
					character_name: 'Anila',
					element: 'Fire'
				})
			])
		);
		expect(team.characters.every((character: any) => !('character' in character))).toBe(true);
	});

	test('Highlander export remains opt-in and ignores Mainhand duplicate names', async () => {
		const db = createTestDb();
		const seeded = await seedCoreRoster(db);

		let exportPayload = await buildRosterExport(db as any);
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

		exportPayload = await buildRosterExport(db as any);
		grid = exportPayload.grids.Fire.find((candidate: any) => candidate.id === seeded.grids.fireGrid.id);
		expect(grid.highlander).toMatchObject({
			enabled: true,
			reason: 'Caim optional',
			ready: true,
			duplicate_weapon_names: [],
			ignored_slots: ['mainhand']
		});

		await db.insert(weaponCopies).values({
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

		exportPayload = await buildRosterExport(db as any);
		grid = exportPayload.grids.Fire.find((candidate: any) => candidate.id === seeded.grids.fireGrid.id);
		expect(grid.highlander.ready).toBe(false);
		expect(grid.highlander.duplicate_weapon_names).toEqual(['Wilnas Finger']);
	});
});
