import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiOk } from '../../../lib/api-response';
import { authenticateRequest, requireAdministrator } from '../../../lib/route-auth';
import {
  CLEAR_COPY_STATE_CONFIRMATION,
  SEED_DUMMY_DATA_CONFIRMATION,
  resetDatabaseCopyState,
  seedDatabaseDummyData,
  type ResetRequest
} from '../../../lib/services/backup';

export const Route = createFileRoute('/api/backup/reset')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return apiError(400, 'VALIDATION_ERROR', 'Request body must be valid JSON.');
        }

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return apiError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object.');
        }
        const resetRequest = body as ResetRequest;

        if (resetRequest.action !== 'clear' && resetRequest.action !== 'seed') {
          return apiError(400, 'VALIDATION_ERROR', 'Action must be either "clear" or "seed".');
        }

        if (resetRequest.action === 'seed') {
          const stage = auth.env.DEPLOYMENT_STAGE;
          if (stage !== 'local' && stage !== 'e2e') {
            return apiError(403, 'FORBIDDEN', 'Dummy data seeding is available only in local test environments.');
          }
          const denied = requireAdministrator(auth);
          if (denied) return denied;
        }

        const expected = resetRequest.action === 'clear' ? CLEAR_COPY_STATE_CONFIRMATION : SEED_DUMMY_DATA_CONFIRMATION;
        if (resetRequest.confirmation !== expected) {
          return apiError(400, 'VALIDATION_ERROR', `Type ${expected} to continue.`);
        }

        try {
          if (resetRequest.action === 'clear') {
            await resetDatabaseCopyState(auth.env, auth.user.id);
            return apiOk({ success: true, action: 'clear' as const, completed_at: new Date().toISOString() });
          }
          return apiOk(await seedDatabaseDummyData(auth.env, auth.user.id));
        } catch (error) {
          console.error('[backup/reset] operation failed', error);
          return apiError(500, 'INTERNAL_ERROR', 'Database reset operation failed.');
        }
      }
    }
  }
});
