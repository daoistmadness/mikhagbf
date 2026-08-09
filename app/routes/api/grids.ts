import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import { createGrid, GridServiceError, listGrids } from '../../lib/services/grids';

const element = z.enum(['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark']);
const querySchema = z.object({ element: element.optional() });
const schema = z.object({ name: z.string().trim().max(120).optional(), element, category: z.string().trim().max(80).optional(), highlanderEnabled: z.boolean().optional(), highlanderReason: z.string().trim().max(500).nullable().optional() });

function fail(error: unknown) {
  if (error instanceof GridServiceError) return apiError(error.status, error.code === 'GRID_LINKED' ? 'GRID_LINKED' : error.status === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', error.message);
  console.error('[grids] request failed', error);
  return apiError(500, 'INTERNAL_ERROR', 'Grid request failed.');
}

export const Route = createFileRoute('/api/grids')({ server: { handlers: {
  GET: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid grid query.', parsed.error.issues);
    try { return apiOk(await listGrids(auth.db, auth.user.id, parsed.data.element)); } catch (error) { return fail(error); }
  },
  POST: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
    try { return apiOk(await createGrid(auth.db, auth.user.id, parsed.data), 201); } catch (error) { return fail(error); }
  }
} } });
