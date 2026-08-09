import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:teams');

	try {
		const [teamsRes, firstCharRes, gridsRes] = await Promise.all([
			fetch('/api/teams'),
			fetch('/api/characters?owned=true&limit=100&offset=0'),
			fetch('/api/grids')
		]);

		if (!teamsRes.ok || !firstCharRes.ok || !gridsRes.ok) {
			throw new Error('Failed to load teams required data');
		}

		const [teamsBody, firstCharBody, gridsBody] = await Promise.all([
			teamsRes.json() as Promise<{ data: any[] }>,
			firstCharRes.json() as Promise<{ data: any[]; total: number }>,
			gridsRes.json() as Promise<{ data: any[] }>
		]);

		const totalCharacters = firstCharBody.total ?? 0;
		const collectedCharacters = [...(firstCharBody.data ?? [])];

		if (totalCharacters > 100) {
			const promises: Promise<Response>[] = [];
			for (let offset = 100; offset < totalCharacters; offset += 100) {
				promises.push(fetch(`/api/characters?owned=true&limit=100&offset=${offset}`));
			}
			const charResponses = await Promise.all(promises);
			const charBodies = await Promise.all(
				charResponses.map((res) => {
					if (!res.ok) throw new Error('Failed to fetch remaining characters');
					return res.json() as Promise<{ data: any[] }>;
				})
			);
			for (const cb of charBodies) {
				collectedCharacters.push(...(cb.data ?? []));
			}
		}

		return {
			teams: teamsBody.data ?? [],
			characters: collectedCharacters,
			grids: gridsBody.data ?? []
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load teams',
			teams: [],
			characters: [],
			grids: []
		};
	}
};
