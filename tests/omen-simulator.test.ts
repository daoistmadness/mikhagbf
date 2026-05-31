import { describe, expect, test } from 'bun:test';
import { runGridDiagnostics } from '../src/lib/grid-diagnostics';
import { simulateSieteHL } from '../src/lib/omen-simulator';
import { sieteRaidProfile } from '../src/lib/raid-db';

const fireTeam = { element: 'Fire' };
const windTeam = { element: 'Wind' };

function validFireGrid() {
	return {
		element: 'Fire',
		weapons: {
			mainhand: [
				{
					slotIndex: 0,
					weapon_copy_id: 10,
					weapon: { id: 1, name: 'Fire Mainhand', element: 'Fire', series: 'Other' }
				}
			],
			basic: [
				{
					slotIndex: 0,
					weapon_copy_id: 11,
					key_skill_2: 'Skill Cap',
					key_skill_3: 'Stamina',
					weapon: { id: 2, name: 'Fire Dark Opus', element: 'Fire', series: 'Dark Opus' }
				}
			],
			extra: []
		},
		summons: {
			main: [{ slotIndex: 0, summon_copy_id: 1, summon: { id: 1, name: 'Fire Omega', element: 'Fire', series: 'Omega' } }],
			friend: [{ slotIndex: 0, summon: { id: 1, name: 'Fire Omega', element: 'Fire', series: 'Omega' } }]
		}
	};
}

describe('curated raid profile database', () => {
	test('models Siete HL as a Fire-attacker raid with universal 77,777,777 damage omens', () => {
		expect(sieteRaidProfile).toMatchObject({
			id: 'siete-hl',
			element: 'Wind',
			recommendedAttackerElement: 'Fire',
			minRank: 200
		});
		expect(sieteRaidProfile.omens).toEqual([
			expect.objectContaining({
				id: 'siete-universal-omen',
				thresholdType: 'damage',
				value: 77777777
			}),
			expect.objectContaining({
				id: 'siete-carro-magnifico',
				thresholdType: 'plain-damage-survival',
				value: 77777
			})
		]);
	});
});

describe('deterministic grid diagnostics', () => {
	test('flags attacker element and weapon element blockers in the seeded Wind Siete fixture shape', () => {
		const diagnostics = runGridDiagnostics(
			windTeam,
			{
				element: 'Wind',
				weapons: {
					mainhand: [
						{ slotIndex: 0, weapon_copy_id: 2, weapon: { id: 7, name: 'Joyeuse', element: 'Wind', series: 'Other' } }
					],
					basic: [
						{
							slotIndex: 0,
							weapon_copy_id: 1,
							key_skill_2: 'Alpha',
							key_skill_3: 'Stamina',
							weapon: { id: 844, name: 'Staff of Repudiation', element: 'Water', series: 'Dark Opus' }
						}
					],
					extra: []
				},
				summons: {
					main: [{ slotIndex: 0, summon_copy_id: 1, summon: { id: 20, name: 'Tiamat Omega', element: 'Wind', series: 'Omega' } }]
				}
			},
			sieteRaidProfile
		);

		expect(diagnostics.isValid).toBe(false);
		expect(diagnostics.blockers.map((entry) => entry.type)).toEqual(
			expect.arrayContaining(['ATTACKER_ELEMENT_MISMATCH', 'ELEMENT_MISMATCH'])
		);
	});

	test('accepts snake_case export fields and treats missing Opus keys as conditional diagnostics', () => {
		const diagnostics = runGridDiagnostics(
			fireTeam,
			{
				element: 'Fire',
				weapons: {
					mainhand: [],
					basic: [
						{
							slot_index: 0,
							weapon_copy_id: 22,
							key_skill_2: null,
							key_skill_3: 'Stamina',
							weapon: { id: 2, name: 'Fire Dark Opus', element: 'Fire', series: 'Dark Opus' }
						}
					],
					extra: []
				},
				summons: {
					main: [{ slot_index: 0, summon_copy_id: 1, summon: { id: 1, name: 'Fire Omega', element: 'Fire', series: 'Omega' } }]
				}
			},
			sieteRaidProfile
		);

		expect(diagnostics.isValid).toBe(true);
		expect(diagnostics.conditionals).toEqual([
			expect.objectContaining({ type: 'MISSING_OPUS_KEY', severity: 'conditional' })
		]);
	});

	test('flags clear Omega and Primal aura mismatch as a blocker', () => {
		const diagnostics = runGridDiagnostics(
			fireTeam,
			{
				element: 'Fire',
				weapons: {
					mainhand: [],
					basic: [
						{
							slotIndex: 0,
							weapon_copy_id: 1,
							weapon: { id: 4, name: 'Primal Fire Weapon', element: 'Fire', series: 'Primal' }
						}
					],
					extra: []
				},
				summons: {
					main: [{ slotIndex: 0, summon_copy_id: 1, summon: { id: 1, name: 'Fire Omega', element: 'Fire', series: 'Omega' } }]
				}
			},
			sieteRaidProfile
		);

		expect(diagnostics.blockers).toEqual([
			expect.objectContaining({ type: 'AURA_MISMATCH', severity: 'blocker' })
		]);
	});
});

describe('Siete omen simulator', () => {
	test('returns NOT READY and GAP omens when deterministic blockers exist', () => {
		const result = simulateSieteHL(
			windTeam,
			{
				element: 'Wind',
				weapons: {
					mainhand: [],
					basic: [
						{ slotIndex: 0, weapon_copy_id: 1, weapon: { id: 844, name: 'Staff of Repudiation', element: 'Water', series: 'Dark Opus' } }
					],
					extra: []
				},
				summons: { main: [{ slotIndex: 0, summon: { id: 20, name: 'Tiamat Omega', element: 'Wind', series: 'Omega' } }] }
			}
		);

		expect(result.readiness).toBe('NOT READY');
		expect(result.results.every((omen) => omen.status === 'GAP')).toBe(true);
		expect(result.results[0].evidence).toContain('Blocked by deterministic diagnostics');
	});

	test('returns CONDITIONAL when diagnostics pass because damage and HP are not modeled', () => {
		const result = simulateSieteHL(fireTeam, validFireGrid());

		expect(result.readiness).toBe('CONDITIONAL');
		expect(result.diagnostics.blockers).toHaveLength(0);
		expect(result.results).toEqual([
			expect.objectContaining({
				omenId: 'siete-universal-omen',
				status: 'CONDITIONAL',
				evidence: expect.stringContaining('damage burst potential is unprovable')
			}),
			expect.objectContaining({
				omenId: 'siete-carro-magnifico',
				status: 'CONDITIONAL',
				evidence: expect.stringContaining('survival against 77,777 plain damage is unprovable')
			})
		]);
	});
});
