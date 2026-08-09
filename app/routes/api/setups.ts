import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import {
  deleteSetupGuide,
  getSetupGuideBySlug,
  listSetupGuides,
  SetupGuideServiceError,
  upsertSetupGuide
} from '../../lib/services/setup-guides';

export const Route = createFileRoute('/api/setups')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const slug = url.searchParams.get('slug');

        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;
        const isAdmin = Boolean(auth.env.ADMIN_USER_ID && auth.user.id === auth.env.ADMIN_USER_ID);

        try {
          if (slug) {
            const guide = await getSetupGuideBySlug(auth.db, slug, { publishedOnly: !isAdmin });
            if (!guide) return apiError(404, 'NOT_FOUND', 'Setup guide not found.');
            return apiOk(guide);
          }

          const guides = await listSetupGuides(auth.db, { publishedOnly: !isAdmin });
          return apiOk(guides);
        } catch (error) {
          console.error('[api/setups] GET failed', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to retrieve setup guides.');
        }
      },
      POST: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;

        if (!auth.env.ADMIN_USER_ID || auth.user.id !== auth.env.ADMIN_USER_ID) {
          return apiError(403, 'FORBIDDEN', 'Administrator privileges required.');
        }

        try {
          const body = await request.json().catch(() => null);
          if (!body) return apiError(400, 'VALIDATION_ERROR', 'JSON body required.');

          const guide = await upsertSetupGuide(auth.db, body);
          return apiOk(guide, 201);
        } catch (error) {
          if (error instanceof SetupGuideServiceError) {
            return apiError(error.status, (error.code || 'VALIDATION_ERROR') as any, error.message);
          }
          console.error('[api/setups] POST failed', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to create setup guide.');
        }
      },
      PUT: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;

        if (!auth.env.ADMIN_USER_ID || auth.user.id !== auth.env.ADMIN_USER_ID) {
          return apiError(403, 'FORBIDDEN', 'Administrator privileges required.');
        }

        try {
          const body = await request.json().catch(() => null);
          if (!body) return apiError(400, 'VALIDATION_ERROR', 'JSON body required.');

          const guide = await upsertSetupGuide(auth.db, body);
          return apiOk(guide, 200);
        } catch (error) {
          if (error instanceof SetupGuideServiceError) {
            return apiError(error.status, (error.code || 'VALIDATION_ERROR') as any, error.message);
          }
          console.error('[api/setups] PUT failed', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to update setup guide.');
        }
      },
      DELETE: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;

        if (!auth.env.ADMIN_USER_ID || auth.user.id !== auth.env.ADMIN_USER_ID) {
          return apiError(403, 'FORBIDDEN', 'Administrator privileges required.');
        }

        try {
          const url = new URL(request.url);
          const idStr = url.searchParams.get('id');
          if (!idStr) return apiError(400, 'VALIDATION_ERROR', 'Parameter "id" is required.');

          const result = await deleteSetupGuide(auth.db, Number(idStr));
          return apiOk(result);
        } catch (error) {
          if (error instanceof SetupGuideServiceError) {
            return apiError(error.status, (error.code || 'NOT_FOUND') as any, error.message);
          }
          console.error('[api/setups] DELETE failed', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to delete setup guide.');
        }
      }
    }
  }
});
