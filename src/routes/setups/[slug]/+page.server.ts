import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPublishedSetupGuide, getRelatedGbfPages } from '$lib/content/setup-guides';
import { buildCanonicalUrl } from '$lib/site';

export const load: PageServerLoad = async ({ params, url }) => {
	const guide = getPublishedSetupGuide(params.slug);
	if (!guide) {
		throw error(404, 'Setup guide not found');
	}

	return {
		canonicalUrl: buildCanonicalUrl(`/setups/${guide.slug}`, url.origin),
		guide,
		relatedGbfPages: getRelatedGbfPages(guide)
	};
};
