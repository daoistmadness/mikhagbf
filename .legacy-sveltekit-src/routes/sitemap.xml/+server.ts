import type { RequestHandler } from './$types';
import { listPublishedSetupGuides } from '$lib/content/setup-guides';
import { gbfPages } from '$lib/pseo/gbf-pages';
import { buildCanonicalUrl } from '$lib/site';

const PUBLIC_ROUTES = [
	'/landing',
	'/login',
	'/welcome',
	'/gbf',
	...Object.keys(gbfPages).map((slug) => `/gbf/${slug}`),
	'/setups',
	...listPublishedSetupGuides().map((guide) => `/setups/${guide.slug}`)
];

export const GET: RequestHandler = async ({ url }) => {
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_ROUTES.map((route) => `  <url><loc>${buildCanonicalUrl(route, url.origin)}</loc></url>`).join('\n')}
</urlset>`;

	return new Response(body, {
		headers: {
			'content-type': 'application/xml; charset=utf-8'
		}
	});
};
