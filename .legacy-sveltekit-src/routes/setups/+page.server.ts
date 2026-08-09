import type { PageServerLoad } from './$types';
import { listPublishedSetupGuides } from '$lib/content/setup-guides';
import { buildCanonicalUrl } from '$lib/site';

export const load: PageServerLoad = async ({ url }) => {
	return {
		canonicalUrl: buildCanonicalUrl('/setups', url.origin),
		guides: listPublishedSetupGuides()
	};
};
