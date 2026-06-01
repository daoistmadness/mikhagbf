import { json, type RequestHandler } from '@sveltejs/kit';
import { eq, and } from 'drizzle-orm';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { buildRosterExport } from '$lib/server/services/export-service';
import { users } from '../../../../schema';
import { checkShareRateLimit } from '$lib/server/rate-limiter';

export const GET: RequestHandler = async ({ platform, params, url, getClientAddress }) => {
	const env = platform?.env;
	if (!env?.DB) {
		return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
	}

	const ip = getClientAddress();
	const db = getDb(env);

	const { allowed } = await checkShareRateLimit(db, ip);
	if (!allowed) {
		return new Response('Rate limit exceeded', { status: 429 });
	}

	const slug = (params as Record<string, string>).slug;
	if (!slug) {
		return apiError(404, 'NOT_FOUND', 'Not found');
	}
	
	const user = await db
		.select({ id: users.id })
		.from(users)
		.where(
			and(
				eq(users.publicSlug, slug),
				eq(users.publicExport, true)
			)
		)
		.get();

	if (!user) {
		// Return 404 for both unknown slugs AND disabled exports to prevent enumeration.
		return apiError(404, 'NOT_FOUND', 'Not found');
	}

	const includeUnowned = url.searchParams.get('include_unowned') === 'true';
	const includeCharacterDetails = url.searchParams.get('include_character_details') === 'true';
	// Enforcing 'full' scope per deferred phase constraints.
	// If a user queries other scopes, they will just get the full roster export.

	const exportPayload = await buildRosterExport(db, user.id, includeUnowned, includeCharacterDetails);
	
	return json(exportPayload);
};
