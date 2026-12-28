import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiOk } from '../../../../lib/api-response';
import { authenticateRequest } from '../../../../lib/route-auth';
import { regeneratePublicExportLink } from '../../../../lib/services/public-export';
import { resolveSiteOrigin } from '../../../../lib/site';
import { checkPublicExportMutationRateLimit } from '../../../../lib/services/rate-limiter';

export const Route = createFileRoute('/api/settings/public-export/regenerate')({
  server: { handlers: { POST: async ({ request }) => {
    const auth = await authenticateRequest(request);
    if (auth instanceof Response) return auth;
    if (!(await checkPublicExportMutationRateLimit(auth.db, auth.user.id)).allowed) return apiError(429, 'RATE_LIMITED', 'Too many public export changes. Try again in an hour.');
    try { const origin = new URL(request.url).origin; return apiOk(await regeneratePublicExportLink(auth.db, auth.user.id, origin, resolveSiteOrigin(origin))); }
    catch (error) { console.error('Failed to regenerate public export', error); return apiError(500, 'INTERNAL_ERROR', 'Failed to regenerate public export link.'); }
  } } }
});
