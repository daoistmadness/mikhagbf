import { createFileRoute } from '@tanstack/react-router';
import { getDb } from '../../../db/client';
import { apiError } from '../../../lib/api-response';
import { getClientIp, getRuntimeEnv } from '../../../lib/runtime';
import {
  buildElementCharactersExport,
  buildElementPackageExport,
  buildElementTeamExport,
  buildOwnedCharactersExport,
  buildRosterExport,
  normalizeRecurringTasksMode
} from '../../../lib/services/export';
import { checkShareRateLimit } from '../../../lib/services/rate-limiter';
import { resolvePublicExportUserId } from '../../../lib/services/public-export';
import { exportQuerySchema, queryObject } from '../../../lib/validation/p1-p2';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
type Element = (typeof elements)[number];
export const Route = createFileRoute('/share/$slug/json')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const env = getRuntimeEnv();
        if (!env.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
        const db = getDb(env.DB);

        const { allowed } = await checkShareRateLimit(db, getClientIp(request));
        if (!allowed) return new Response('Rate limit exceeded', { status: 429 });

        const userId = await resolvePublicExportUserId(db, params.slug);
        if (!userId) return apiError(404, 'NOT_FOUND', 'Not found');

        const url = new URL(request.url);
        const parsed = exportQuerySchema.safeParse(queryObject(url));
        if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Invalid export query.', parsed.error.issues);
        const { scope, element } = parsed.data;
        if (['characters', 'team', 'element'].includes(scope) && !element) {
          return apiError(400, 'VALIDATION_ERROR', 'Valid element is required for this export scope.');
        }

        const common = {
          includeCharacterDetails: parsed.data.include_character_details === 'true',
          promptOptimized: parsed.data.prompt_optimized === 'true',
          includeUnownedCharacters: parsed.data.include_unowned_characters !== undefined
            ? parsed.data.include_unowned_characters !== 'false'
            : undefined,
          characters: parsed.data.characters,
          format: parsed.data.format
        };
        const format = common.format;
        const includeUnowned = parsed.data.include_unowned === 'true';
        const recurringTasksMode = normalizeRecurringTasksMode(parsed.data.recurring_tasks);

        if (scope === 'full') return Response.json(await buildRosterExport(db, userId, { ...common, includeUnowned, recurringTasksMode }));
        if (scope === 'owned-characters') return Response.json(await buildOwnedCharactersExport(db, userId, common));
        if (scope === 'characters') return Response.json(await buildElementCharactersExport(db, userId, element as Element, common));
        if (scope === 'team') return Response.json(await buildElementTeamExport(db, userId, element as Element, { format }));
        return Response.json(await buildElementPackageExport(db, userId, element as Element, { ...common, includeUnowned }));
      }
    }
  }
});
