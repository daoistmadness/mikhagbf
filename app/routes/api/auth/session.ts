import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiOk } from '../../../lib/api-response';
import { refreshSession, shouldRefreshSession } from '../../../lib/auth';
import { sessionCookie } from '../../../lib/http';
import { resolveAuthenticatedSession } from '../../../lib/auth-session';
import { applySecurityHeaders } from '../../../middleware/context';

export const Route = createFileRoute('/api/auth/session')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let auth;
        try {
          auth = await resolveAuthenticatedSession(request);
        } catch {
          const response = apiError(500, 'INTERNAL_ERROR', 'Authentication service unavailable.');
          applySecurityHeaders(response.headers);
          return response;
        }
        if (!auth) {
          const response = apiError(401, 'UNAUTHORIZED', 'Authentication required.');
          applySecurityHeaders(response.headers);
          return response;
        }

        const response = apiOk({
          authenticated: true,
          user: { id: auth.user.id, role: auth.user.role, pin_set: auth.user.pinSet }
        });
        if (shouldRefreshSession(auth.user.session)) {
          await refreshSession(auth.db, auth.user.session.id);
          response.headers.append('Set-Cookie', sessionCookie(request, auth.user.session.id));
        }
        response.headers.set('Cache-Control', 'private, no-store');
        applySecurityHeaders(response.headers);
        return response;
      }
    }
  }
});
