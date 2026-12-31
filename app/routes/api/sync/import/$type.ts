import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiOk } from '../../../../lib/api-response';
import { getDb } from '../../../../db/client';
import { isValidRegistryImportBearer } from '../../../../lib/registry-import-auth';
import { authenticateRequest, requireAdministrator } from '../../../../lib/route-auth';
import { getRuntimeEnv, type RuntimeEnv } from '../../../../lib/runtime';
import { getRegistrySyncStatus, importRegistryRows, publishRegistrySnapshot, resolveRegistryTargetOrigin, type ImportType } from '../../../../lib/services/sync';
import { readBoundedJsonBody } from '../../../../lib/http';
import { MAX_SYNC_IMPORT_BYTES, syncImportSchemas } from '../../../../lib/validation/wiki-sync';
import type { AppDb } from '../../../../lib/auth';

const types = ['characters', 'weapons', 'summons'] as const;

async function authorizeRegistryImport(request: Request, env: RuntimeEnv): Promise<{ db: AppDb } | Response> {
  const authorization = request.headers.get('Authorization');
  if (authorization !== null) {
    if (!await isValidRegistryImportBearer(request, env.WIKI_SYNC_IMPORT_TOKEN)) {
      return apiError(401, 'UNAUTHORIZED', 'Registry import authentication failed.');
    }
    if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
    return { db: getDb(env.DB) };
  }
  const auth = await authenticateRequest(request);
  if (auth instanceof Response) return auth;
  const administrator = requireAdministrator(auth);
  if (administrator) return administrator;
  return { db: auth.db };
}

export const Route = createFileRoute('/api/sync/import/$type')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const env = getRuntimeEnv();
        const authorized = await authorizeRegistryImport(request, env);
        if (authorized instanceof Response) return authorized;
        if (!types.includes(params.type as ImportType)) return apiError(400, 'VALIDATION_ERROR', 'Invalid import type.');
        const type = params.type as ImportType;
        const publicationId = new URL(request.url).searchParams.get('publicationId') ?? undefined;
        if (publicationId !== undefined && !/^[A-Za-z0-9_-]{16,64}$/.test(publicationId)) {
          return apiError(400, 'VALIDATION_ERROR', 'Invalid publication identity.');
        }
        try {
          const targetOrigin = resolveRegistryTargetOrigin(request, env);
          const status = await getRegistrySyncStatus(authorized.db, type, publicationId);
          return apiOk({
            success: true,
            type,
            target: { origin: targetOrigin },
            revision: status.revision,
            contentChecksum: status.contentChecksum,
            updatedAt: status.updatedAt,
            publicationId: status.publicationId,
            targetOrigin: status.targetOrigin,
            receipt: status.receipt
          });
        } catch (error) {
          console.error(JSON.stringify({ event: 'sync.status.failed', type, errorType: error instanceof Error ? error.name : 'UnknownError' }));
          return apiError(500, 'INTERNAL_ERROR', 'Registry status lookup failed.');
        }
      },
      POST: async ({ request, params }) => {
        const env = getRuntimeEnv();
        const authorized = await authorizeRegistryImport(request, env);
        if (authorized instanceof Response) return authorized;

        if (!types.includes(params.type as ImportType)) return apiError(400, 'VALIDATION_ERROR', 'Invalid import type.');
        if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
          return apiError(400, 'VALIDATION_ERROR', 'Content-Type must be application/json.');
        }
        const body = await readBoundedJsonBody(request, MAX_SYNC_IMPORT_BYTES);
        if (!body.ok) return apiError(body.reason === 'too_large' ? 413 : 400, 'VALIDATION_ERROR', body.reason === 'too_large' ? 'Import payload exceeds the 2 MiB limit.' : 'Malformed JSON request body.');
        const type = params.type as ImportType;
        const parsed = syncImportSchemas[type].safeParse(body.value);
        if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid registry import rows.', parsed.error.issues);

        if (parsed.data.publication) {
          try {
            const targetOrigin = resolveRegistryTargetOrigin(request, env);
            const result = await publishRegistrySnapshot(authorized.db, type, parsed.data.publication, parsed.data.rows, targetOrigin);
            if (result.status === 'INVALID') {
              return Response.json({
                success: false,
                status: result.status,
                type,
                error: result.error ?? 'Invalid registry publication.',
                code: 'VALIDATION_ERROR',
                reason: result.code
              }, { status: 400, headers: { 'Cache-Control': 'private, no-store' } });
            }
            if (result.status === 'CONFLICT') {
              return Response.json({
                success: false,
                status: result.status,
                type,
                error: result.error ?? 'Registry revision conflict.',
                code: 'CONFLICT',
                reason: result.code,
                publicationId: result.publicationId,
                currentRevision: result.currentRevision,
                currentChecksum: result.currentChecksum ?? null
              }, { status: 409, headers: { 'Cache-Control': 'private, no-store' } });
            }
            return apiOk(result);
          } catch (error) {
            console.error(JSON.stringify({ event: 'sync.publish.failed', type, errorType: error instanceof Error ? error.name : 'UnknownError' }));
            return apiError(500, 'INTERNAL_ERROR', 'Registry import failed. No partial registry changes were committed.');
          }
        }

        try {
          return apiOk(await importRegistryRows(authorized.db, type, parsed.data.rows));
        } catch (error) {
          console.error(JSON.stringify({ event: 'sync.import.failed', type, errorType: error instanceof Error ? error.name : 'UnknownError' }));
          return apiError(500, 'INTERNAL_ERROR', 'Registry import failed. No partial registry changes were committed.');
        }
      }
    }
  }
});
