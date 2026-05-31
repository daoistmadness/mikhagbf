import { runGridDiagnostics } from './grid-diagnostics';
import type { ExportGridLike, ExportTeamLike, GridDiagnostics } from './grid-diagnostics';
import type { RaidProfile } from './raid-db';

export type VirtualUpgrade = {
	slotType: 'mainhand' | 'basic' | 'extra' | 'main' | 'friend' | 'sub' | 'sub_aura';
	slotIndex: number;
	// Optionally virtually replace the equipped item
	replaceWith?: {
		id: number;
		name: string;
		element: string;
		series: string;
	};
	// Virtual stars (0-5)
	targetStars?: number;
	// Virtual transcendence (0-5)
	targetTransLevel?: number;
	// Virtual keys for Opus/Draconic
	keySkill2?: string | null;
	keySkill3?: string | null;
	// Virtually bind the slot (e.g. resolve UNBOUND_COPY)
	bindCopy?: boolean;
};

export type InvestmentImpact = {
	damascusBarsCost: number;
	goldBricksCost: number;
	sunlightStonesCost: number;
	beforeDiagnostics: GridDiagnostics;
	afterDiagnostics: GridDiagnostics;
	readinessShift: 'IMPROVED' | 'UNRESTRICTED' | 'NO_CHANGE' | 'DEGRADED';
};

/**
 * Deep clones a grid structure.
 */
function cloneGrid(grid: ExportGridLike): ExportGridLike {
	return JSON.parse(JSON.stringify(grid));
}

/**
 * Damascus & Gold Brick Investment Simulator Core Engine.
 * Virtually applies uncaps, key swaps, and weapon replacements on a cloned sandbox grid,
 * then evaluates rare resource requirements and compares grid diagnostic shifts.
 */
export function simulateInvestment(
	team: ExportTeamLike,
	grid: ExportGridLike,
	upgrades: VirtualUpgrade[],
	targetRaid: RaidProfile
): InvestmentImpact {
	// 1. Clones the original grid to avoid mutating active state
	const virtualGrid = cloneGrid(grid);
	let damascusBarsCost = 0;
	let goldBricksCost = 0;
	let sunlightStonesCost = 0;

	// Evaluate Before Diagnostics
	const beforeDiagnostics = runGridDiagnostics(team, grid, targetRaid);

	// 2. Process virtual upgrades
	for (const up of upgrades) {
		const isWeapon = ['mainhand', 'basic', 'extra'].includes(up.slotType);
		const isSummon = ['main', 'friend', 'sub', 'sub_aura'].includes(up.slotType);

		if (isWeapon) {
			const typeKey = up.slotType as 'mainhand' | 'basic' | 'extra';
			const slotList = virtualGrid.weapons?.[typeKey] ?? [];
			let slot = slotList.find((s) => (s.slotIndex ?? s.slot_index) === up.slotIndex);

			if (!slot) {
				// If the slot is empty but we are virtually replacing it, initialize it
				if (up.replaceWith) {
					slot = {
						slotIndex: up.slotIndex,
						stars: 0,
						transcendenceLevel: 0,
						weapon_copy_id: null,
						weapon: {
							id: up.replaceWith.id,
							name: up.replaceWith.name,
							element: up.replaceWith.element,
							series: up.replaceWith.series
						}
					};
					if (!virtualGrid.weapons) virtualGrid.weapons = {};
					if (!virtualGrid.weapons[typeKey]) virtualGrid.weapons[typeKey] = [];
					virtualGrid.weapons[typeKey].push(slot);
				} else {
					continue;
				}
			}

			const weapon = slot.weapon;

			// Handle virtual weapon replacement
			if (up.replaceWith && weapon) {
				weapon.id = up.replaceWith.id;
				weapon.name = up.replaceWith.name;
				weapon.element = up.replaceWith.element;
				weapon.series = up.replaceWith.series;
				slot.stars = 0;
				slot.transcendenceLevel = 0;
			}

			const currentStars = slot.stars ?? 0;
			const currentTrans = slot.transcendenceLevel ?? slot.transcendence_level ?? 0;

			// Apply virtual stars uncap & compute brick cost
			if (up.targetStars !== undefined && weapon) {
				const targetStars = up.targetStars;
				const deltaStars = Math.max(0, targetStars - currentStars);

				if (weapon.series === 'Primal' || weapon.series === 'Other') {
					// Premium Grand/Brickable weapons cost 1 Damascus Bar per star uncap
					damascusBarsCost += deltaStars;
				} else if (weapon.series === 'Dark Opus') {
					// Opus 4★ -> 5★ requires 1 Gold Brick
					if (currentStars < 5 && targetStars >= 5) {
						goldBricksCost += 1;
					}
				} else if (weapon.series === 'Ultima') {
					// Ultima 4★ -> 5★ requires 1 Gold Brick
					if (currentStars < 5 && targetStars >= 5) {
						goldBricksCost += 1;
					}
				}
				slot.stars = targetStars;
			}

			// Apply virtual transcendence level uncap & compute brick cost
			if (up.targetTransLevel !== undefined && weapon) {
				const targetTrans = up.targetTransLevel;
				const deltaTrans = Math.max(0, targetTrans - currentTrans);

				if (weapon.series === 'Dark Opus') {
					// Opus Transcendence stage 1 (Level 210) requires 1 Gold Brick
					if (currentTrans === 0 && targetTrans >= 1) {
						goldBricksCost += 1;
					}
				}
				slot.transcendenceLevel = targetTrans;
			}

			// Apply key skill virtual changes
			if (up.keySkill2 !== undefined) {
				slot.keySkill2 = up.keySkill2;
				slot.key_skill_2 = up.keySkill2;
			}
			if (up.keySkill3 !== undefined) {
				slot.keySkill3 = up.keySkill3;
				slot.key_skill_3 = up.keySkill3;
			}

			// Apply virtual copy binding
			if (up.bindCopy) {
				slot.weapon_copy_id = 99999; // mock virtual copy binding
				slot.weaponCopyId = 99999;
			}
		} else if (isSummon) {
			const typeKey = up.slotType as 'main' | 'friend' | 'sub' | 'sub_aura';
			const slotList = virtualGrid.summons?.[typeKey] ?? [];
			let slot = slotList.find((s) => (s.slotIndex ?? s.slot_index) === up.slotIndex);

			if (!slot) {
				if (up.replaceWith) {
					slot = {
						slotIndex: up.slotIndex,
						stars: 0,
						transcendenceLevel: 0,
						summon_copy_id: null,
						summon: {
							id: up.replaceWith.id,
							name: up.replaceWith.name,
							element: up.replaceWith.element,
							series: up.replaceWith.series
						}
					};
					if (!virtualGrid.summons) virtualGrid.summons = {};
					if (!virtualGrid.summons[typeKey]) virtualGrid.summons[typeKey] = [];
					virtualGrid.summons[typeKey].push(slot);
				} else {
					continue;
				}
			}

			const currentStars = slot.stars ?? 0;
			const summon = slot.summon;

			// Handle virtual summon replacement
			if (up.replaceWith && summon) {
				summon.id = up.replaceWith.id;
				summon.name = up.replaceWith.name;
				summon.element = up.replaceWith.element;
				summon.series = up.replaceWith.series;
			}

			// Apply virtual uncap & compute Sunlight Stone cost
			if (up.targetStars !== undefined && summon) {
				const targetStars = up.targetStars;
				const deltaStars = Math.max(0, targetStars - currentStars);

				const premiumSummonSeries = ['Primal', 'Providence', 'Genesis', 'Archangel', 'Six Dragons', 'Dynamis', 'Other'];
				if (premiumSummonSeries.includes(summon.series ?? '')) {
					// Premium summons cost 1 Sunlight Stone per star uncap
					sunlightStonesCost += deltaStars;
				}
				slot.stars = targetStars;
			}

			if (up.targetTransLevel !== undefined) {
				slot.transcendenceLevel = up.targetTransLevel;
			}

			// Apply virtual copy binding
			if (up.bindCopy) {
				slot.summon_copy_id = 99999;
				slot.summonCopyId = 99999;
			}
		}
	}

	// Evaluate After Diagnostics
	const afterDiagnostics = runGridDiagnostics(team, virtualGrid, targetRaid);

	// Compute shift type
	let readinessShift: 'IMPROVED' | 'UNRESTRICTED' | 'NO_CHANGE' | 'DEGRADED' = 'NO_CHANGE';

	const beforeBlockers = beforeDiagnostics.blockers.length;
	const beforeConditionals = beforeDiagnostics.conditionals.length;
	const afterBlockers = afterDiagnostics.blockers.length;
	const afterConditionals = afterDiagnostics.conditionals.length;

	if (afterDiagnostics.isValid && !beforeDiagnostics.isValid) {
		readinessShift = 'UNRESTRICTED';
	} else if (afterBlockers < beforeBlockers || afterConditionals < beforeConditionals) {
		readinessShift = 'IMPROVED';
	} else if (afterBlockers > beforeBlockers || afterConditionals > beforeConditionals) {
		readinessShift = 'DEGRADED';
	}

	return {
		damascusBarsCost,
		goldBricksCost,
		sunlightStonesCost,
		beforeDiagnostics,
		afterDiagnostics,
		readinessShift
	};
}
