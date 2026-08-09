import { createFileRoute } from '@tanstack/react-router';
import { apiError } from '../../../lib/api-response';
import { authenticateRequest } from '../../../lib/route-auth';
import {
  buildElementCharactersExport,
  buildElementPackageExport,
  buildElementTeamExport,
  buildOwnedCharactersExport,
  buildRosterExport,
  normalizeRecurringTasksMode
} from '../../../lib/services/export';
import { exportQuerySchema, queryObject } from '../../../lib/validation/p1-p2';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
type Element = (typeof elements)[number];

export const Route = createFileRoute('/api/export/roster')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;

        const url = new URL(request.url);
        const parsed = exportQuerySchema.safeParse(queryObject(url));
        if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid export query.', parsed.error.issues);
        const { scope, element } = parsed.data;
        if (['characters', 'team', 'element'].includes(scope) && !element) {
          return apiError(400, 'VALIDATION_ERROR', 'Valid element is required for this export scope.');
        }

        const includeUnowned = parsed.data.include_unowned === 'true';
        const includeCharacterDetails = parsed.data.include_character_details === 'true';
        const promptOptimized = parsed.data.prompt_optimized === 'true';
        const includeUnownedCharacters = parsed.data.include_unowned_characters === undefined ? undefined : parsed.data.include_unowned_characters !== 'false';
        const characters = parsed.data.characters;
        const recurringTasksMode = normalizeRecurringTasksMode(parsed.data.recurring_tasks);
        const include = parsed.data.include;
        const includeKeys = include
          ? include.split(',').map((value) => value.trim()).filter((value) => value.length > 0)
          : undefined;
        const format = parsed.data.format;
        const privateHeaders = { 'Cache-Control': 'private, no-store' };

        try {
          if (scope === 'full') {
            return Response.json(await buildRosterExport(auth.db, auth.user.id, {
              includeUnowned,
              includeCharacterDetails,
              promptOptimized,
              includeUnownedCharacters,
              characters,
              recurringTasksMode,
              include: includeKeys,
              format
            }), { headers: privateHeaders });
          }
          if (scope === 'owned-characters') {
            return Response.json(await buildOwnedCharactersExport(auth.db, auth.user.id, {
              includeCharacterDetails,
              promptOptimized,
              includeUnownedCharacters,
              characters,
              format
            }), { headers: privateHeaders });
          }
          if (scope === 'characters') {
            return Response.json(await buildElementCharactersExport(auth.db, auth.user.id, element as Element, {
              includeCharacterDetails,
              promptOptimized,
              includeUnownedCharacters,
              characters,
              format
            }), { headers: privateHeaders });
          }
          if (scope === 'team') {
            return Response.json(await buildElementTeamExport(auth.db, auth.user.id, element as Element, { format }), { headers: privateHeaders });
          }
          return Response.json(await buildElementPackageExport(auth.db, auth.user.id, element as Element, {
            includeUnowned,
            includeCharacterDetails,
            promptOptimized,
            includeUnownedCharacters,
            characters,
            format
          }), { headers: privateHeaders });
        } catch (error) {
          console.error('[export/roster] export failed', error);
          return apiError(500, 'INTERNAL_ERROR', 'Failed to build roster export.');
        }
      }
    }
  }
});
