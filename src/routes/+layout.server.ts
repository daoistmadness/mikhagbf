import type { LayoutServerLoad } from './$types';
import { buildCanonicalUrl } from '$lib/site';

const INDEXABLE_PREFIXES = ['/landing', '/login', '/welcome', '/gbf', '/setups', '/share'];

function robotsForPath(pathname: string) {
	return INDEXABLE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
		? 'index, follow'
		: 'noindex, nofollow';
}

export const load: LayoutServerLoad = async ({ locals, url }) => {
	return {
		user: locals.user ? { id: locals.user.id } : null,
		canonicalUrl: buildCanonicalUrl(`${url.pathname}${url.search}`, url.origin),
		ogImageUrl: buildCanonicalUrl('/og-image.png', url.origin),
		robots: robotsForPath(url.pathname)
	};
};
