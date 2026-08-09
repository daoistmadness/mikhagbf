import { describe, expect, test } from 'bun:test';
import { simulateInvestment } from '../src/lib/investment-simulator';
import { sieteRaidProfile } from '../src/lib/raid-db';

const fireTeam = { element: 'Fire' };

function sampleFireGrid() {
	return {
		element: 'Fire',
			weapons: {
				mainhand: [
					{
						slot_index: 0,
						weapon_copy_id: 1,
						weapon: { id: 1, name: 'Fire Sword', element: 'Fire', series: 'Other' }
					}
				],
				basic: [
					{
						slot_index: 0,
						weapon_copy_id: null, // unbound
						stars: 4,
						transcendence_level: 0,
						key_skill_2: null, // missing Opus setup
						key_skill_3: 'Stamina',
						weapon: { id: 2, name: 'Scythe of Repudiation', element: 'Fire', series: 'Dark Opus' }
					},
					{
						slot_index: 1,
						weapon_copy_id: null, // unbound
						stars: 3,
						weapon: { id: 3, name: 'Colossus Cane Omega', element: 'Fire', series: 'Omega' }
				}
			],
			extra: []
		},
			summons: {
				main: [
					{
						slot_index: 0,
						summon_copy_id: null, // unbound
						stars: 0,
						summon: { id: 10, name: 'Agni', element: 'Fire', series: 'Primal' }
				}
			]
		}
	};
}

describe('Damascus & Gold Brick Investment Simulator', () => {
	test('calculates correct Gold Brick costs for Dark Opus 5-star and transcendence uncap stages', () => {
		const grid = sampleFireGrid();

		// 4★ to 5★ Opus uncap costs exactly 1 Gold Brick
		const impact1 = simulateInvestment(
			fireTeam,
			grid,
			[
				{
					slotType: 'basic',
					slot_index: 0,
					targetStars: 5
				}
			],
			sieteRaidProfile
		);

		expect(impact1.goldBricksCost).toBe(1);
		expect(impact1.damascusBarsCost).toBe(0);
		expect(impact1.sunlightStonesCost).toBe(0);

		// 4★ to 6★ (Transcendence 1) Opus uncap costs exactly 2 Gold Bricks (1 for 5★ + 1 for trans)
		const impact2 = simulateInvestment(
			fireTeam,
			grid,
			[
				{
					slotType: 'basic',
					slot_index: 0,
					targetStars: 5,
					targetTransLevel: 1
				}
			],
			sieteRaidProfile
		);

		expect(impact2.goldBricksCost).toBe(2);
	});

	test('calculates correct Damascus Bar costs for premium Grand and other brickable weapons', () => {
		const grid = sampleFireGrid();

		// Virtually replacing basic slot 0 with a 0★ Grand weapon, then virtually uncapping it to 4★
		const impact = simulateInvestment(
			fireTeam,
			grid,
			[
				{
					slotType: 'basic',
					slot_index: 0,
					replaceWith: {
						id: 99,
						name: 'Crimson Finger',
						element: 'Fire',
						series: 'Primal'
					},
					targetStars: 4
				}
			],
			sieteRaidProfile
		);

		expect(impact.damascusBarsCost).toBe(4); // 0★ to 4★ costs 4 Damascus Bars
		expect(impact.goldBricksCost).toBe(0);
	});

	test('calculates correct Sunlight Stone costs for premium summons and skips Omega series summons', () => {
		const grid = sampleFireGrid();

		// Uncapping premium Primal summon Agni 0★ -> 3★ costs 3 Sunlight Stones
		const impactPrimal = simulateInvestment(
			fireTeam,
			grid,
			[
				{
					slotType: 'main',
					slot_index: 0,
					targetStars: 3
				}
			],
			sieteRaidProfile
		);

		expect(impactPrimal.sunlightStonesCost).toBe(3);

		// Virtually replacing main summon with Omega Tiamat summon and uncapping 0★ -> 3★ costs 0 Sunlight Stones
		const impactOmega = simulateInvestment(
			fireTeam,
			grid,
			[
				{
					slotType: 'main',
					slot_index: 0,
					replaceWith: {
						id: 100,
						name: 'Tiamat Omega',
						element: 'Wind',
						series: 'Omega'
					},
					targetStars: 3
				}
			],
			sieteRaidProfile
		);

		expect(impactOmega.sunlightStonesCost).toBe(0);
	});

	test('proves that key swapping, copy binding, and uncap upgrades resolve grid diagnostics', () => {
		const grid = sampleFireGrid();

		// Original grid has two conditional diagnostics:
		// 1. UNBOUND_COPY on the basic 0 Opus
		// 2. MISSING_OPUS_KEY on the basic 0 Opus
		// and one blocker diagnostic:
		// AURA_MISMATCH because main summon is Primal (Agni) but basic 0 is Omega-boosted Opus
		const before = simulateInvestment(fireTeam, grid, [], sieteRaidProfile);
		expect(before.beforeDiagnostics.isValid).toBe(false);
		expect(before.beforeDiagnostics.conditionals.map(d => d.type)).toEqual(
			expect.arrayContaining(['UNBOUND_COPY', 'MISSING_OPUS_KEY'])
		);

		// Apply virtual upgrades: bind copy, configure missing keySkill2, and replace Agni with Omega summon to fix aura mismatch
		const impact = simulateInvestment(
			fireTeam,
			grid,
			[
				{
					slotType: 'basic',
					slot_index: 0,
					bindCopy: true,
					key_skill_2: 'Skill Cap'
				},
				{
					slotType: 'basic',
					slot_index: 1,
					bindCopy: true
				},
				{
					slotType: 'main',
					slot_index: 0,
					replaceWith: {
						id: 200,
						name: 'Colossus Omega',
						element: 'Fire',
						series: 'Omega'
					},
					bindCopy: true
				}
			],
			sieteRaidProfile
		);

		expect(impact.afterDiagnostics.isValid).toBe(true);
		expect(impact.afterDiagnostics.diagnostics).toHaveLength(0);
		expect(impact.readinessShift).toBe('UNRESTRICTED');
	});
});
