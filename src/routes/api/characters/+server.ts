import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import * as v from 'valibot';
import { characterCreateSchema, characterDeleteSchema, characterUpdateSchema } from '$lib/server/validation/registry';
import { createCharacter, deleteCharacter, listCharacters, updateCharacter } from '$lib/server/services/characters-service';
import { respond } from '$lib/server/services/service-response';

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export const GET: RequestHandler = async ({ url, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  return respond(await listCharacters(getDb(env), {
    userId: locals.user!.id,
    limit: Number(url.searchParams.get('limit')) || 50,
    offset: Number(url.searchParams.get('offset')) || 0,
    element: url.searchParams.get('element'),
    version: url.searchParams.get('version'),
    ownedOnly: url.searchParams.get('owned') === 'true',
    name: url.searchParams.get('name')
  }));
};

export const POST: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request);
  const result = v.safeParse(characterCreateSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  return respond(await createCharacter(getDb(env), locals.user!.id, result.output));
};

export const PUT: RequestHandler = async ({ request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request);
  const result = v.safeParse(characterUpdateSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  return respond(await updateCharacter(getDb(env), locals.user!.id, result.output));
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const body = await readJson(request);
  const result = v.safeParse(characterDeleteSchema, body);
  if (!result.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', result.issues);

  return respond(await deleteCharacter(getDb(env), result.output));
};
