import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest, requireAdministrator } from '../../lib/route-auth';
import { bulkUpdateCharacters, CharacterServiceError, createCharacter, listAllCharactersForRoster, listCharacters, updateCharacter } from '../../lib/services/characters';
import { registryListQuerySchema } from '../../lib/validation/p1-p2';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
const versions = ['Standard', 'Grand', 'Eternal', 'Evoker', 'Summer', 'Yukata', '4 Saints', '12 Generals', 'Fantasy', 'Collab'] as const;
const characterFields = { notes: z.string().trim().optional(), is_owned: z.boolean().optional(), level: z.number().int().min(0).optional(), awakening_type: z.string().trim().optional(), awakening_level: z.number().int().min(0).optional(), emp_notes: z.string().trim().optional(), ring_earring_notes: z.string().trim().optional(), role_tags: z.string().trim().optional(), is_favorite: z.boolean().optional() };
const createSchema = z.object({ name: z.string().trim().min(1), element: z.enum(elements), version: z.enum(versions), ...characterFields });
const updateFields = { name: z.string().trim().min(1).optional(), element: z.enum(elements).optional(), version: z.enum(versions).optional(), ...characterFields };
const updateSchema = z.object({ id: z.number().int().positive(), ...updateFields });
const bulkSchema = z.object({ updates: z.array(updateSchema).min(1).max(100) });

function handleServiceError(error: unknown) {
  if (error instanceof CharacterServiceError) return apiError(error.status, error.status === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', error.message);
  console.error('[characters] request failed', error);
  return apiError(500, 'INTERNAL_ERROR', 'Character request failed.');
}

export const Route = createFileRoute('/api/characters')({
  server: { handlers: {
    GET: async ({ request }) => {
      const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
      const url = new URL(request.url);
      const parsed = registryListQuerySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
      if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid character query.', parsed.error.issues);
      try {
        const query = { ...parsed.data, ownedOnly: parsed.data.owned === 'true' };
        return apiOk(parsed.data.full === 'true'
          ? await listAllCharactersForRoster(auth.db, auth.user.id, query)
          : await listCharacters(auth.db, auth.user.id, query));
      } catch (error) { return handleServiceError(error); }
    },
    POST: async ({ request }) => {
      const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
      const administrator = requireAdministrator(auth); if (administrator) return administrator;
      const parsed = createSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
      try { return apiOk({ data: await createCharacter(auth.db, auth.user.id, parsed.data) }, 201); } catch (error) { return handleServiceError(error); }
    },
    PUT: async ({ request }) => {
      const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
      const parsed = updateSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
      if (['name', 'element', 'version'].some((field) => field in parsed.data)) {
        const administrator = requireAdministrator(auth); if (administrator) return administrator;
      }
      try { return apiOk({ data: await updateCharacter(auth.db, auth.user.id, parsed.data) }); } catch (error) { return handleServiceError(error); }
    },
    PATCH: async ({ request }) => {
      const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
      const parsed = bulkSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
      if (parsed.data.updates.some((update) => ['name', 'element', 'version'].some((field) => field in update))) {
        const administrator = requireAdministrator(auth); if (administrator) return administrator;
      }
      try { return apiOk(await bulkUpdateCharacters(auth.db, auth.user.id, parsed.data.updates)); } catch (error) { return handleServiceError(error); }
    },
    DELETE: async () => apiError(403, 'FORBIDDEN', 'Registry deletion is restricted.')
  }}
});
