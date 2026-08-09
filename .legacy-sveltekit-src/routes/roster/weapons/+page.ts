import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, depends }) => {
	depends('app:roster-weapons');

	try {
		const [res, tasksRes] = await Promise.all([
			fetch('/api/weapons?limit=50&offset=0'),
			fetch('/api/recurring-tasks?frequency=all&include_disabled=true')
		]);
		if (!res.ok) {
			throw new Error('Failed to load weapons');
		}
		const body = (await res.json()) as { data: any[]; total: number };
		const tasksBody = tasksRes.ok ? ((await tasksRes.json()) as { data?: any[] }) : { data: [] };
		return {
			weapons: body.data ?? [],
			total: body.total ?? 0,
			recurringTasks: tasksBody.data ?? []
		};
	} catch (err: any) {
		return {
			error: err.message || 'Failed to load weapons',
			weapons: [],
			total: 0,
			recurringTasks: []
		};
	}
};
