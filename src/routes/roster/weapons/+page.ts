import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:roster-weapons');

	try {
		const res = await fetch('/api/weapons?limit=50&offset=0');
		if (!res.ok) {
			throw new Error('Failed to load weapons');
		}
		const body = (await res.json()) as { data: any[]; total: number };
		return {
			weapons: body.data ?? [],
			total: body.total ?? 0
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load weapons',
			weapons: [],
			total: 0
		};
	}
};
