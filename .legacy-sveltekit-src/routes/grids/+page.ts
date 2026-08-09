import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:grids');

	try {
		const res = await fetch('/api/grids');
		if (!res.ok) {
			throw new Error('Failed to load grids');
		}
		const body = (await res.json()) as { data: any[] };
		return {
			grids: body.data ?? []
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load grids',
			grids: []
		};
	}
};
