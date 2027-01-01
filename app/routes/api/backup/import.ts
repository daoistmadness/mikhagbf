import { createFileRoute } from '@tanstack/react-router';
import { authenticateRequest } from '../../../lib/route-auth';
import { restoreDatabaseBackup, type RestoreRequest } from '../../../lib/services/backup';

export const Route = createFileRoute('/api/backup/import')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ success: false, error: 'Request body must be valid JSON.' }, {
            status: 400,
            headers: { 'Cache-Control': 'private, no-store' }
          });
        }

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return Response.json({ success: false, error: 'Request body must be a JSON object.' }, {
            status: 400,
            headers: { 'Cache-Control': 'private, no-store' }
          });
        }

        try {
          const result = await restoreDatabaseBackup(auth.env, auth.user.id, body as RestoreRequest);
          return Response.json(result.body, {
            status: result.status,
            headers: { 'Cache-Control': 'private, no-store' }
          });
        } catch (error) {
          console.error('[backup/import] restore failed', error);
          return Response.json({
            success: false,
            error: error instanceof Error ? error.message : 'Database restore failed.'
          }, {
            status: 500,
            headers: { 'Cache-Control': 'private, no-store' }
          });
        }
      }
    }
  }
});
