import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, platform }) => {
	const adminUserId = platform?.env?.ADMIN_USER_ID;
	if (!adminUserId || locals?.user?.id !== adminUserId) {
		throw error(403, 'Forbidden');
	}
	return {};
};
