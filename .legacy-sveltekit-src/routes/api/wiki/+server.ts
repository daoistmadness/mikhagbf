import { json, type RequestHandler } from '@sveltejs/kit';
import { WIKI_AUDIT_ENDPOINT, WIKI_AUDIT_USER_AGENT } from '$lib/wiki-audit';

export const GET: RequestHandler = async ({ url }) => {
	const upstream = new URL(WIKI_AUDIT_ENDPOINT);
	upstream.search = url.search;

	try {
		const response = await fetch(upstream.toString(), {
			headers: {
				Accept: 'application/json, text/plain, */*',
				'Api-User-Agent': WIKI_AUDIT_USER_AGENT
			},
			cache: 'no-store'
		});

		const body = await response.text();
		const headers = new Headers();
		const contentType = response.headers.get('content-type');
		if (contentType) headers.set('content-type', contentType);
		const apiError = response.headers.get('MediaWiki-API-Error');
		if (apiError) headers.set('MediaWiki-API-Error', apiError);
		headers.set('cache-control', 'no-store');

		return new Response(body, {
			status: response.status,
			headers
		});
	} catch (error) {
		console.error('[api/wiki] proxy failed', error);
		return json(
			{ error: 'Wiki proxy request failed.', code: 'INTERNAL_ERROR' },
			{ status: 502 }
		);
	}
};
