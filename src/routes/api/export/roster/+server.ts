import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import {
  buildElementCharactersExport,
  buildElementPackageExport,
  buildElementTeamExport,
  buildOwnedCharactersExport,
  buildRosterExport
} from '$lib/server/services/export-service';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
type Element = (typeof elements)[number];
const scopes = ['full', 'owned-characters', 'characters', 'team', 'element'] as const;
type Scope = (typeof scopes)[number];

function isScope(value: string | null): value is Scope {
  return !!value && scopes.includes(value as Scope);
}

function isElement(value: string | null): value is Element {
  return !!value && elements.includes(value as Element);
}

export const GET: RequestHandler = async ({ platform, url, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const scope = url.searchParams.get('scope') ?? 'full';
  const element = url.searchParams.get('element');
  if (!isScope(scope)) return apiError(400, 'VALIDATION_ERROR', 'Invalid export scope.');

  const elementRequired = ['characters', 'team', 'element'].includes(scope);
  if (elementRequired && !isElement(element)) {
    return apiError(400, 'VALIDATION_ERROR', 'Valid element is required for this export scope.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const includeUnowned = url.searchParams.get('include_unowned') === 'true';
  const includeCharacterDetails = url.searchParams.get('include_character_details') === 'true';
  const promptOptimized = url.searchParams.get('prompt_optimized') === 'true';
  const includeUnownedCharacters = url.searchParams.get('include_unowned_characters') !== 'false';

  if (scope === 'full') {
    return json(await buildRosterExport(db, userId, {
      includeUnowned,
      includeCharacterDetails,
      promptOptimized,
      includeUnownedCharacters
    }));
  }
  if (scope === 'owned-characters') {
    return json(await buildOwnedCharactersExport(db, userId, {
      includeCharacterDetails,
      promptOptimized,
      includeUnownedCharacters
    }));
  }
  
  // Scopes below require element, which has been validated above
  const el = element as Element;
  if (scope === 'characters') {
    return json(await buildElementCharactersExport(db, userId, el, {
      includeCharacterDetails,
      promptOptimized,
      includeUnownedCharacters
    }));
  }
  if (scope === 'team') return json(await buildElementTeamExport(db, userId, el));
  return json(await buildElementPackageExport(db, userId, el, {
    includeUnowned,
    includeCharacterDetails,
    promptOptimized,
    includeUnownedCharacters
  }));
};
