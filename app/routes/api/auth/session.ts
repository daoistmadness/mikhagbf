import { createFileRoute } from '@tanstack/react-router';
import { apiOk } from '../../../lib/api-response';
import { refreshSession, shouldRefreshSession } from '../../../lib/auth';
import { sessionCookie } from '../../../lib/http';
import { authenticateRequest } from '../../../lib/route-auth';
import { applySecurityHeaders } from '../../../middleware/context';

export const Route = createFileRoute('/api/auth/session')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) {
          auth.headers.set('Cache-Control', 'private, no-store');
          applySecurityHeaders(auth.headers);
          return auth;
        }

        const response = apiOk({
          authenticated: true,
          user: { id: auth.user.id, pin_set: auth.user.pinSet }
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
