import { createFileRoute } from '@tanstack/react-router';
import { getDb } from '../../../db/client';
import { apiError, apiOk } from '../../../lib/api-response';
import { isValidPin, setUserPin } from '../../../lib/auth';
import { clearPendingRegistrationCookie, getCookie, isSameOriginMutation, sessionCookie } from '../../../lib/http';
import { getRuntimeEnv } from '../../../lib/runtime';
import { seedNewUser } from '../../../lib/services/registration';

export const Route = createFileRoute('/api/auth/set-pin')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return apiError(403, 'FORBIDDEN', 'Cross-origin mutation rejected.');
        const env = getRuntimeEnv();
        if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

        const userId = getCookie(request, 'pending_auth_user');
        if (!userId) return apiError(401, 'UNAUTHORIZED', 'Registration session expired.');

        let body: { pin?: unknown } | null = null;
        try {
          body = await request.json() as { pin?: unknown };
        } catch {
          body = null;
        }
        if (!isValidPin(body?.pin)) return apiError(400, 'VALIDATION_ERROR', 'PIN must be 4 to 8 digits.');

        try {
          const db = getDb(env.DB);
          const session = await setUserPin(db, userId, body.pin);
          if (!session) return apiError(401, 'UNAUTHORIZED', 'Registration session expired.');

          await seedNewUser(db, userId);
          const response = apiOk({ message: 'PIN set.' });
          response.headers.append('Set-Cookie', clearPendingRegistrationCookie(request));
          response.headers.append('Set-Cookie', sessionCookie(request, session.id));
          return response;
        } catch (error) {
          console.error('Failed to set PIN', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to set PIN.');
        }
      }
    }
  }
});
