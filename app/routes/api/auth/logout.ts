import { createFileRoute } from '@tanstack/react-router';
import { getDb } from '../../../db/client';
import { apiError, apiOk } from '../../../lib/api-response';
import { deleteSession } from '../../../lib/auth';
import { clearSessionCookie, getCookie } from '../../../lib/http';
import { getRuntimeEnv } from '../../../lib/runtime';

export const Route = createFileRoute('/api/auth/logout')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env = getRuntimeEnv();
        if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

        const sessionId = getCookie(request, 'auth_session');
        if (sessionId) await deleteSession(getDb(env.DB), sessionId);

        const response = apiOk({ message: 'Logged out.' });
        response.headers.append('Set-Cookie', clearSessionCookie(request));
        return response;
      }
    }
  }
});
