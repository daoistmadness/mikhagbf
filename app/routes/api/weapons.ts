import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest, requireAdministrator } from '../../lib/route-auth';
import { createWeapon, deleteWeapon, InventoryServiceError, listAllWeaponsForRoster, listWeapons, updateWeapon } from '../../lib/services/inventory';
import { registryListQuerySchema } from '../../lib/validation/p1-p2';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
const types = ['Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Bow', 'Harp', 'Katana', 'Gun', 'Melee'] as const;
const series = ['Omega', 'Primal', 'Dark Opus', 'Ultima', 'Bahamut', 'Revans', 'Exo', 'CCW', 'Draconic', 'Ancestral', 'Ennead', 'Astral', 'Seraphic', 'Revenant', 'NWF', 'World', 'Superlative', 'Illustrious', 'Other'] as const;
const createSchema = z.object({ name: z.string().trim().min(1), element: z.enum(elements), type: z.enum(types), series: z.enum(series), is_highlander_eligible: z.boolean().optional() });
const updateSchema = createSchema.partial().extend({ id: z.number().int().positive() });

function fail(error: unknown) {
  if (error instanceof InventoryServiceError) return apiError(error.status, error.status === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', error.message);
  console.error('[weapons] request failed', error);
  return apiError(500, 'INTERNAL_ERROR', 'Weapon request failed.');
}

export const Route = createFileRoute('/api/weapons')({ server: { handlers: {
  GET: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const parsed = registryListQuerySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid weapon query.', parsed.error.issues);
    try {
      const query = { ...parsed.data, ownedOnly: parsed.data.owned === 'true' };
      return apiOk(parsed.data.full === 'true'
        ? await listAllWeaponsForRoster(auth.db, auth.user.id, query)
        : await listWeapons(auth.db, auth.user.id, query));
    } catch (error) { return fail(error); }
  },
  POST: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const administrator = requireAdministrator(auth); if (administrator) return administrator;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
    try { return apiOk(await createWeapon(auth.db, parsed.data), 201); } catch (error) { return fail(error); }
  },
  PUT: async ({ request }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const administrator = requireAdministrator(auth); if (administrator) return administrator;
    const body: any = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
    if (body && ['stars', 'quantity', 'awakening_type', 'awakening_level', 'transcendence_level', 'notes'].some((key) => key in body)) return apiError(400, 'VALIDATION_ERROR', 'Copy fields must use the copy endpoint.');
    try { return apiOk(await updateWeapon(auth.db, parsed.data)); } catch (error) { return fail(error); }
  },
  DELETE: async () => apiError(403, 'FORBIDDEN', 'Registry deletion is restricted.')
} } });
