import { runGridDiagnostics, type ExportGridLike, type ExportTeamLike, type GridDiagnostics } from './grid-diagnostics';
import { sieteRaidProfile, type RaidProfile } from './raid-db';

export type OmenStatus = 'GAP' | 'CONDITIONAL' | 'PASS';
export type ReadinessStatus = 'NOT READY' | 'CONDITIONAL' | 'READY';

export type OmenResult = {
	omenId: string;
	omenName: string;
	status: OmenStatus;
	evidence: string;
};

export type SimulationResult = {
	readiness: ReadinessStatus;
	diagnostics: GridDiagnostics;
	results: OmenResult[];
};

function conditionalEvidence(omen: RaidProfile['omens'][number]) {
	if (omen.thresholdType === 'plain-damage-survival') {
		return `Grid diagnostics have no hard blockers, but survival against ${omen.value.toLocaleString()} plain damage is unprovable from the current schema because party HP, mitigation, guts, and substitute state are not modeled.`;
	}

	return `Grid diagnostics have no hard blockers, but ${omen.value.toLocaleString()} damage burst potential is unprovable from the current schema because weapon skills, summon aura values, character attack, and damage caps are not modeled.`;
}

export function simulateSieteHL(team: ExportTeamLike, grid: ExportGridLike, targetRaid: RaidProfile = sieteRaidProfile): SimulationResult {
	const diagnostics = runGridDiagnostics(team, grid, targetRaid);

	if (diagnostics.blockers.length > 0) {
		return {
			readiness: 'NOT READY',
			diagnostics,
			results: targetRaid.omens.map((omen) => ({
				omenId: omen.id,
				omenName: omen.name,
				status: 'GAP',
				evidence: `Blocked by deterministic diagnostics: ${diagnostics.blockers[0].message}`
			}))
		};
	}

	return {
		readiness: 'CONDITIONAL',
		diagnostics,
		results: targetRaid.omens.map((omen) => ({
			omenId: omen.id,
			omenName: omen.name,
			status: 'CONDITIONAL',
			evidence: conditionalEvidence(omen)
		}))
	};
}
