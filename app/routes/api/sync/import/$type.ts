import { createFileRoute } from '@tanstack/react-router';
import { apiError } from '../../../../lib/api-response';
import { getDb } from '../../../../db/client';
import { isValidRegistryImportBearer } from '../../../../lib/registry-import-auth';
import { authenticateRequest, requireAdministrator } from '../../../../lib/route-auth';
import { getRuntimeEnv } from '../../../../lib/runtime';
import { importRegistryRows, type ImportType } from '../../../../lib/services/sync';
import { readBoundedJsonBody } from '../../../../lib/http';
import { MAX_SYNC_IMPORT_BYTES, syncImportSchemas } from '../../../../lib/validation/wiki-sync';

const types = ['characters', 'weapons', 'summons'] as const;
export const Route = createFileRoute('/api/sync/import/$type')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const authorization = request.headers.get('Authorization');
        let db;
        if (authorization !== null) {
          const env = getRuntimeEnv();
          if (!await isValidRegistryImportBearer(request, env.WIKI_SYNC_IMPORT_TOKEN)) {
            return apiError(401, 'UNAUTHORIZED', 'Registry import authentication failed.');
          }
          if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
          db = getDb(env.DB);
        } else {
          const auth = await authenticateRequest(request);
          if (auth instanceof Response) return auth;
          const administrator = requireAdministrator(auth);
          if (administrator) return administrator;
          db = auth.db;
        }

        if (!types.includes(params.type as ImportType)) return apiError(400, 'VALIDATION_ERROR', 'Invalid import type.');
        if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
          return apiError(400, 'VALIDATION_ERROR', 'Content-Type must be application/json.');
        }
        const body = await readBoundedJsonBody(request, MAX_SYNC_IMPORT_BYTES);
        if (!body.ok) return apiError(body.reason === 'too_large' ? 413 : 400, 'VALIDATION_ERROR', body.reason === 'too_large' ? 'Import payload exceeds the 2 MiB limit.' : 'Malformed JSON request body.');
        const type = params.type as ImportType;
        const parsed = syncImportSchemas[type].safeParse(body.value);
        if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid registry import rows.', parsed.error.issues);

        try {
          return Response.json(await importRegistryRows(db, type, parsed.data.rows), { headers: { 'Cache-Control': 'private, no-store' } });
        } catch (error) {
          console.error(JSON.stringify({ event: 'sync.import.failed', type, errorType: error instanceof Error ? error.name : 'UnknownError' }));
          return apiError(500, 'INTERNAL_ERROR', 'Registry import failed. No partial registry changes were committed.');
        }
      }
    }
  }
});
