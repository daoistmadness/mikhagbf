import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:dashboard');

	try {
		const [
			charOwnedRes,
			charRegistryRes,
			wepOwnedRes,
			wepRegistryRes,
			sumOwnedRes,
			sumRegistryRes,
			teamsRes,
			gridsRes,
			tasksRes,
			readinessRes
		] = await Promise.all([
			fetch('/api/characters?owned=true&limit=1'),
			fetch('/api/characters?limit=1'),
			fetch('/api/weapons?owned=true&limit=1'),
			fetch('/api/weapons?limit=1'),
			fetch('/api/summons?owned=true&limit=1'),
			fetch('/api/summons?limit=1'),
			fetch('/api/teams'),
			fetch('/api/grids'),
			fetch('/api/recurring-tasks'),
			fetch('/api/readiness')
		]);

		const rawData = await Promise.all([
			charOwnedRes.ok ? charOwnedRes.json() : { total: 0 },
			charRegistryRes.ok ? charRegistryRes.json() : { total: 0 },
			wepOwnedRes.ok ? wepOwnedRes.json() : { total: 0 },
			wepRegistryRes.ok ? wepRegistryRes.json() : { total: 0 },
			sumOwnedRes.ok ? sumOwnedRes.json() : { total: 0 },
			sumRegistryRes.ok ? sumRegistryRes.json() : { total: 0 },
			teamsRes.ok ? teamsRes.json() : { data: [] },
			gridsRes.ok ? gridsRes.json() : { data: [] },
			tasksRes.ok ? tasksRes.json() : { data: [] },
			readinessRes.ok ? readinessRes.json() : { data: { aiExportReady: false, nextFixes: [] } }
		]);

		const charData = rawData[0] as { total: number };
		const charRegistryData = rawData[1] as { total: number };
		const wepData = rawData[2] as { total: number };
		const wepRegistryData = rawData[3] as { total: number };
		const sumData = rawData[4] as { total: number };
		const sumRegistryData = rawData[5] as { total: number };
		const teamsData = rawData[6] as { data: any[] };
		const gridsData = rawData[7] as { data: any[] };
		const tasksData = rawData[8] as { data: any[] };
		const readinessData = rawData[9] as { data: { aiExportReady: boolean; nextFixes: any[] } };

		return {
			charactersTotal: charData.total ?? 0,
			registryCharactersTotal: charRegistryData.total ?? 0,
			weaponsTotal: wepData.total ?? 0,
			registryWeaponsTotal: wepRegistryData.total ?? 0,
			summonsTotal: sumData.total ?? 0,
			registrySummonsTotal: sumRegistryData.total ?? 0,
			teams: teamsData.data ?? [],
			grids: gridsData.data ?? [],
			tasks: tasksData.data ?? [],
			readiness: readinessData.data ?? { aiExportReady: false, nextFixes: [] }
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load dashboard data',
			charactersTotal: 0,
			registryCharactersTotal: 0,
			weaponsTotal: 0,
			registryWeaponsTotal: 0,
			summonsTotal: 0,
			registrySummonsTotal: 0,
			teams: [],
			grids: [],
			tasks: [],
			readiness: { aiExportReady: false, nextFixes: [] }
		};
	}
};
