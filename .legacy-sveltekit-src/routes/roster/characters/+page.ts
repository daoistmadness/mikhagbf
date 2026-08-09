import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:roster-characters');

	try {
		const res = await fetch('/api/characters?limit=50&offset=0');
		if (!res.ok) {
			throw new Error('Failed to load characters');
		}
		const body = (await res.json()) as { data: any[]; total: number };
		return {
			characters: body.data ?? [],
			total: body.total ?? 0
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load characters',
			characters: [],
			total: 0
		};
	}
};
