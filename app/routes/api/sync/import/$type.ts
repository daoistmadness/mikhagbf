import { createFileRoute } from '@tanstack/react-router';
import { apiError } from '../../../../lib/api-response';
import { authenticateRequest } from '../../../../lib/route-auth';
import { importRegistryRows, type ImportType } from '../../../../lib/services/sync';
import { syncImportSchema } from '../../../../lib/validation/p1-p2';

const types = ['characters', 'weapons', 'summons'] as const;
export const Route = createFileRoute('/api/sync/import/$type')({ server: { handlers: { POST: async ({ request, params }) => {
  const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
  if (!auth.env.ADMIN_USER_ID || auth.user.id !== auth.env.ADMIN_USER_ID) return apiError(403, 'FORBIDDEN', 'Administrator privileges required.');
  if (!types.includes(params.type as ImportType)) return apiError(400, 'VALIDATION_ERROR', 'Invalid import type.');
  const parsed = syncImportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Missing or invalid rows array.', parsed.error.issues);
  try { return Response.json(await importRegistryRows(auth.db, params.type as ImportType, parsed.data.rows), { headers: { 'Cache-Control': 'private, no-store' } }); }
  catch (error) { console.error('[sync/import] request failed', error); return apiError(500, 'INTERNAL_ERROR', 'Registry import failed.'); }
} } } });
