import type { RequestHandler } from './$types';
import { buildCanonicalUrl } from '$lib/site';

const PUBLIC_ROUTES = [
	'/landing',
	'/login',
	'/welcome',
	'/gbf',
	'/gbf/roster-planner',
	'/gbf/weapon-grid-planner',
	'/gbf/team-planner',
	'/gbf/ai-roster-analysis-export',
	'/gbf/daily-weekly-checklist',
	'/gbf/unite-and-fight-planner',
	'/gbf/account-progression-tracker',
	'/gbf/grid-notes-template',
	'/gbf/team-notes-template'
] as const;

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
