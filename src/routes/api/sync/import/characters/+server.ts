import { sql } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { characters } from '../../../../../../schema';
import { buildCharacterDisplayName, chunkArray, mapCharacterVersion, mapElement } from '$lib/utils';

type CargoCharacterTitle = {
  id?: string | null;
  name?: string | null;
  link?: string | null;
  _pageName?: string | null;
  element?: string | null;
  rarity?: string | null;
  series?: string | null;
};

type CargoCharacterRow = {
  title?: CargoCharacterTitle;
};

type ImportBody = {
  rows: CargoCharacterRow[];
};


export const POST: RequestHandler = async ({ request, platform }) => {
  try {
    const env = platform?.env;
    if (!env?.DB) {
      console.error('[import/characters] D1 binding missing');
      return json({ success: false, error: 'D1 binding "DB" is not configured.' }, { status: 500 });
    }

    let body: ImportBody;
    try {
      body = await request.json();
    } catch (e: any) {
      console.error('[import/characters] JSON parse failed', e);
      return json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
    }

    if (!Array.isArray(body?.rows)) {
      return json({ success: false, error: 'Missing or invalid rows array' }, { status: 400 });
    }

    if (body.rows.length === 0) {
      return json({ success: true, inserted: 0, updated: 0, failed: 0, total: 0 });
    }

    const db = getDb(env);
    const stats = { inserted: 0, updated: 0, failed: 0, total: 0 };
    const seenNames = new Set<string>();
    const now = Date.now();

    const toUpsert: (typeof characters.$inferInsert)[] = [];

    for (const row of body.rows) {
      const title = row.title;
      const mappedName = buildCharacterDisplayName({
        name: title?.name,
        link: title?.link,
        pageName: title?._pageName,
        series: title?.series
      });
      if (!mappedName) continue;
      if (seenNames.has(mappedName)) continue;
      seenNames.add(mappedName);

      const mappedElement = mapElement(title?.element);
      const mappedVersion = mapCharacterVersion(title?.series);

      toUpsert.push({
        name: mappedName,
        element: mappedElement,
        version: mappedVersion,
        notes: '',
        isOwned: false,
        createdAt: now,
        updatedAt: now
      });
    }

    const upsertChunks = chunkArray(toUpsert, 10);
    for (const chunk of upsertChunks) {
      try {
        await db
          .insert(characters)
          .values(chunk)
          .onConflictDoUpdate({
            target: characters.name,
            set: {
              element: sql`excluded.element`,
              version: sql`excluded.version`,
              updatedAt: now
            }
          });
        stats.updated += chunk.length;
      } catch (error: any) {
        stats.failed += chunk.length;
        console.error('[import/characters] batch upsert failed', error.message || error);
      }
    }

    stats.total = stats.inserted + stats.updated;

    return json({
      success: true,
      ...stats
    });
  } catch (err: any) {
    console.error('[import/characters] CRITICAL ERROR', err.message || err);
    return json({ success: false, error: err.message || 'Internal Error' }, { status: 500 });
  }
};
