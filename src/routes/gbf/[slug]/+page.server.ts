import { error } from '@sveltejs/kit';
import { buildCanonicalUrl } from '$lib/site';
import { gbfPages } from '$lib/pseo/gbf-pages';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const slug = params.slug;
	const page = gbfPages[slug];

	if (!page) {
		throw error(404, 'Page Not Found');
	}

	const canonicalUrl = buildCanonicalUrl(`/gbf/${slug}`, url.origin);

	// Get other related pages for internal linking
	const otherPages = Object.values(gbfPages)
		.filter((p) => p.slug !== slug)
		.map((p) => ({
			slug: p.slug,
			title: p.title.split(' | ')[0] // Shorten title for cleaner link text
		}));

	return {
		page,
		canonicalUrl,
		otherPages
	};
};
