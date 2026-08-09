import type { RequestHandler } from './$types';
import { resolveSiteOrigin } from '$lib/site';

export const GET: RequestHandler = async ({ url }) => {
	const origin = resolveSiteOrigin(url.origin);
	const body = [
		'User-agent: *',
		'Disallow: /',
		'Allow: /landing',
		'Allow: /login',
		'Allow: /welcome',
		'Allow: /gbf/',
		'Allow: /gbf',
		'Allow: /setups/',
		'Allow: /setups',
		'Allow: /share/',
		'Allow: /og-image.png',
		'Disallow: /account',
		'Disallow: /advisor',
		'Disallow: /api/',
		'Disallow: /backup',
		'Disallow: /export',
		'Disallow: /grids',
		'Disallow: /logout',
		'Disallow: /profile',
		'Disallow: /readiness',
		'Disallow: /recurring-tasks',
		'Disallow: /roster',
		'Disallow: /routine',
		'Disallow: /setup',
		'Disallow: /sync-tool',
		'Disallow: /teams',
		`Sitemap: ${origin}/sitemap.xml`
	].join('\n');

	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8'
		}
	});
};
