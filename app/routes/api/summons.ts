import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest, requireAdministrator } from '../../lib/route-auth';
import { createSummon, deleteSummon, InventoryServiceError, listAllSummonsForRoster, listSummons, updateSummon } from '../../lib/services/inventory';
import { registryListQuerySchema } from '../../lib/validation/p1-p2';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
const series = ['Omega', 'Primal', 'Providence', 'Genesis', 'Archangel', 'Six Dragons', 'Dynamis', 'Arcarum', 'Primarch', 'Beast', 'Seasonal', 'Event', 'Collab', 'Other'] as const;
const createSchema = z.object({ name: z.string().trim().min(1), element: z.enum(elements), series: z.enum(series) });
const updateSchema = createSchema.partial().extend({ id: z.number().int().positive() });

function fail(error: unknown) {
  if (error instanceof InventoryServiceError) return apiError(error.status, error.status === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', error.message);
  console.error('[summons] request failed', error);
  return apiError(500, 'INTERNAL_ERROR', 'Summon request failed.');
}

export const Route = createFileRoute('/api/summons')({ server: { handlers: {
  GET: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const parsed = registryListQuerySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid summon query.', parsed.error.issues);
    try {
      const query = { ...parsed.data, ownedOnly: parsed.data.owned === 'true' };
      return apiOk(parsed.data.full === 'true'
        ? await listAllSummonsForRoster(auth.db, auth.user.id, query)
        : await listSummons(auth.db, auth.user.id, query));
    } catch (error) { return fail(error); }
  },
  POST: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const administrator = requireAdministrator(auth); if (administrator) return administrator;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
    try { return apiOk(await createSummon(auth.db, parsed.data), 201); } catch (error) { return fail(error); }
  },
  PUT: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const administrator = requireAdministrator(auth); if (administrator) return administrator;
    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
    try { return apiOk(await updateSummon(auth.db, parsed.data)); } catch (error) { return fail(error); }
  },
  DELETE: async () => apiError(403, 'FORBIDDEN', 'Registry deletion is restricted.')
} } });
