import type { PageServerLoad } from './$types';
import { buildCanonicalUrl } from '$lib/site';

export const load: PageServerLoad = async ({ url }) => {
	return {
		canonicalUrl: buildCanonicalUrl('/landing', url.origin)
	};
};
