import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:roster-summons');

	try {
		const res = await fetch('/api/summons?limit=50&offset=0');
		if (!res.ok) {
			throw new Error('Failed to load summons');
		}
		const body = (await res.json()) as { data: any[]; total: number };
		return {
			summons: body.data ?? [],
			total: body.total ?? 0
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load summons',
			summons: [],
			total: 0
		};
	}
};
