import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { createSummon, deleteSummon, listSummons, updateSummon } from '$lib/server/services/summons-service';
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

  return respond(await listSummons(getDb(env), {
    limit: Number(url.searchParams.get('limit')) || 50,
    offset: Number(url.searchParams.get('offset')) || 0,
    element: url.searchParams.get('element'),
    series: url.searchParams.get('series'),
    ownedOnly: url.searchParams.get('owned') === 'true',
    name: url.searchParams.get('name')?.trim()
  }));
};

export const POST: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return respond(await createSummon(getDb(env), await readJson(request)));
};

export const PUT: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return respond(await updateSummon(getDb(env), await readJson(request)));
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  return respond(await deleteSummon(getDb(env), await readJson(request)));
};
