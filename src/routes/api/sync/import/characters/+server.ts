import { eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { characters, characterVersions, elements } from '../../../../../../schema';
import { chunkArray, mapCharacterVersion, mapElement, normalizeCharacterName } from '$lib/utils';

type CharacterElement = (typeof elements)[number];
type CharacterVersion = (typeof characterVersions)[number];

type CargoCharacterTitle = {
  id?: string | null;
  name?: string | null;
  element?: string | null;
  rarity?: string | null;
  series?: string | null;
  style_name?: string | null;
  'style name'?: string | null;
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
    const existingRecords = await db.select().from(characters);
    const existingMap = new Map(existingRecords.map((r) => [r.name, r.id]));
    const seenNames = new Set<string>();

    const toInsert: (typeof characters.$inferInsert)[] = [];
    const toUpdate: { id: number; data: Partial<typeof characters.$inferInsert> }[] = [];

    for (const row of body.rows) {
      const title = row.title;
      const rawStyle = title?.['style name'] ?? title?.style_name ?? '';
      const styleName = rawStyle === 'Default' ? '' : rawStyle;
      const mappedName = normalizeCharacterName(title?.name, styleName);
      if (!mappedName) continue;
      if (seenNames.has(mappedName)) continue;
      seenNames.add(mappedName);

      const mappedElement = mapElement(title?.element);
      const mappedVersion = mapCharacterVersion(title?.series);

      const existingId = existingMap.get(mappedName);

      if (existingId) {
        toUpdate.push({
          id: existingId,
          data: {
            name: mappedName,
            element: mappedElement,
            version: mappedVersion,
            updatedAt: Date.now() as any
          }
        });
      } else {
        toInsert.push({
          name: mappedName,
          element: mappedElement,
          version: mappedVersion,
          isOwned: false
        });
      }
    }

    // Batch Insert in chunks sized for D1's SQL variable limits
    const insertChunks = chunkArray(toInsert, 10);
    for (const chunk of insertChunks) {
      try {
        await db.insert(characters).values(chunk);
        stats.inserted += chunk.length;
      } catch (error: any) {
        stats.failed += chunk.length;
        console.error('[import/characters] batch insert failed', error.message || error);
      }
    }

    // Individual updates
    for (const update of toUpdate) {
      try {
        await db.update(characters).set(update.data).where(eq(characters.id, update.id));
        stats.updated += 1;
      } catch (error: any) {
        stats.failed += 1;
        console.error('[import/characters] update failed', { id: update.id, error: error.message || error });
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
