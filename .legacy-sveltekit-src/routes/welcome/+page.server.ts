import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { buildCanonicalUrl } from '$lib/site';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user) {
		throw redirect(302, '/');
	}

	return {
		canonicalUrl: buildCanonicalUrl('/welcome', url.origin)
	};
};
