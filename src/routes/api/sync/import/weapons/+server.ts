import { eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { elements, weaponSeries, weapons, weaponTypes } from '../../../../../../schema';
import { chunkArray, mapElement, mapWeaponSeries, mapWeaponType, normalizeName } from '$lib/utils';

type CargoWeaponTitle = {
  id?: string | null;
  name?: string | null;
  element?: string | null;
  rarity?: string | null;
  type?: string | null;
  series?: string | null;
};

type CargoWeaponRow = {
  title?: CargoWeaponTitle;
};

type ImportBody = {
  rows: CargoWeaponRow[];
};

export const POST: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ success: false, error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  let body: ImportBody;
  try {
    body = await request.json();
  } catch {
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

  // Fetch all existing weapons for lookup by name
  const existingRecords = await db.select({ id: weapons.id, name: weapons.name }).from(weapons);
  const existingMap = new Map(existingRecords.map((r) => [r.name, r.id]));
  const seenNames = new Set<string>();

  const toInsert: (typeof weapons.$inferInsert)[] = [];
  const toUpdate: { id: number; data: Partial<typeof weapons.$inferInsert> }[] = [];

  for (const row of body.rows) {
    const title = row.title;
    const mappedName = normalizeName(title?.name);
    if (!mappedName) continue;
    
    // Prevent processing duplicate names in the same payload
    if (seenNames.has(mappedName)) continue;
    seenNames.add(mappedName);

    // Map metadata
    const mappedType = mapWeaponType(title?.type);
    if (!mappedType) continue;

    const mappedElement = mapElement(title?.element);
    const mappedSeries = mapWeaponSeries(title?.series);

    const existingId = existingMap.get(mappedName);

    if (existingId) {
      // Update Registry Metadata ONLY
      toUpdate.push({
        id: existingId,
        data: {
          element: mappedElement,
          type: mappedType,
          series: mappedSeries,
          updatedAt: Date.now() as any
        }
      });
    } else {
      // Create new Registry Entry
      toInsert.push({
        name: mappedName,
        element: mappedElement,
        type: mappedType,
        series: mappedSeries,
        isHighlanderEligible: true,
        updatedAt: Date.now() as any
      });
    }
  }

  // Batch Insert in chunks sized for D1 variable limits
  const insertChunks = chunkArray(toInsert, 10);
  for (const chunk of insertChunks) {
    try {
      await db.insert(weapons).values(chunk);
      stats.inserted += chunk.length;
    } catch (error) {
      stats.failed += chunk.length;
      console.error('[import/weapons] batch insert failed', error);
    }
  }

  // Individual metadata updates (Inventory/Copies are preserved as they are in separate tables)
  for (const update of toUpdate) {
    try {
      await db.update(weapons).set(update.data).where(eq(weapons.id, update.id));
      stats.updated += 1;
    } catch (error) {
      stats.failed += 1;
      console.error('[import/weapons] update failed', { id: update.id, error });
    }
  }

  stats.total = stats.inserted + stats.updated;

  return json({
    success: true,
    ...stats
  });
};
