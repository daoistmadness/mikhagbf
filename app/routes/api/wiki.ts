import { createFileRoute } from '@tanstack/react-router';
import { apiError } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import { forwardWikiProxy, validateWikiProxyQuery } from '../../lib/wiki-proxy';

export const Route = createFileRoute('/api/wiki')({ server: { handlers: { GET: async ({ request }) => {
  const auth = await authenticateRequest(request);
  if (auth instanceof Response) return auth;
  if (!auth.env.ADMIN_USER_ID || auth.user.id !== auth.env.ADMIN_USER_ID) return apiError(403, 'FORBIDDEN', 'Administrator privileges required.');

  const validation = validateWikiProxyQuery(new URL(request.url));
  if (!validation.ok) return apiError(400, 'VALIDATION_ERROR', validation.message);

  try {
    return await forwardWikiProxy(validation.upstream);
  } catch (error) {
    console.error('[api/wiki] proxy failed', error instanceof Error ? error.message : error);
    return apiError(502, 'INTERNAL_ERROR', 'Wiki proxy request failed.');
  }
} } } });
