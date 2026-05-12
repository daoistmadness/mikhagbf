import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { createWeapon, deleteWeapon, listWeapons, updateWeapon } from '$lib/server/services/weapons-service';
import { respond } from '$lib/server/services/service-response';

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export const GET: RequestHandler = async ({ url, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return respond(await listWeapons(getDb(env), {
    limit: Number(url.searchParams.get('limit')) || 50,
    offset: Number(url.searchParams.get('offset')) || 0,
    element: url.searchParams.get('element'),
    series: url.searchParams.get('series'),
    type: url.searchParams.get('type'),
    ownedOnly: url.searchParams.get('owned') === 'true',
    name: url.searchParams.get('name')?.trim()
  }));
};

export const POST: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return respond(await createWeapon(getDb(env), await readJson(request)));
};

export const PUT: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return respond(await updateWeapon(getDb(env), await readJson(request)));
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return respond(await deleteWeapon(getDb(env), await readJson(request)));
};
