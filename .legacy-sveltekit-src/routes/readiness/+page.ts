import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:readiness');

	try {
		const res = await fetch('/api/readiness');
		if (!res.ok) {
			throw new Error('Failed to load readiness checks');
		}
		const body = (await res.json()) as { data: any };
		return {
			readiness: body.data
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load readiness checks',
			readiness: null
		};
	}
};
