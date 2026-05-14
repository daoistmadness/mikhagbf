import { sql } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { summons } from '../../../../../../schema';
import { mapElement, mapSummonSeries, normalizeName } from '$lib/utils';
import {
  chunkArray,
  createImportFailureResponse,
  createImportSuccessResponse,
  createImportTimer,
  extractSampleNames
} from '$lib/server/sync/import-utils';

const IMPORT_TYPE = 'summons';
const CHUNK_SIZE = 10;

type CargoSummonTitle = {
  id?: string | null;
  name?: string | null;
  element?: string | null;
  rarity?: string | null;
  series?: string | null;
};

type CargoSummonRow = {
  title?: CargoSummonTitle;
};

type ImportBody = {
  rows: CargoSummonRow[];
};

export const POST: RequestHandler = async ({ request, platform }) => {
  const timer = createImportTimer();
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
    return json(createImportSuccessResponse({
      type: IMPORT_TYPE,
      received: 0,
      processed: 0,
      chunks: 0,
      chunkSize: CHUNK_SIZE,
      durationMs: timer.durationMs()
    }));
  }

  const db = getDb(env);
  const seenNames = new Set<string>();
  const now = Date.now();

  const toUpsert: (typeof summons.$inferInsert)[] = [];

  for (const row of body.rows) {
    const title = row.title;
    const mappedName = normalizeName(title?.name);
    if (!mappedName) continue;
    
    // Prevent processing duplicate names in the same payload
    if (seenNames.has(mappedName)) continue;
    seenNames.add(mappedName);

    // Map metadata
    const mappedElement = mapElement(title?.element);
    const mappedSeries = mapSummonSeries(title?.series);

    toUpsert.push({
      name: mappedName,
      element: mappedElement,
      series: mappedSeries,
      createdAt: now,
      updatedAt: now
    });
  }

  const upsertChunks = chunkArray(toUpsert, CHUNK_SIZE);
  for (const [index, chunk] of upsertChunks.entries()) {
    try {
      await db
        .insert(summons)
        .values(chunk)
        .onConflictDoUpdate({
          target: summons.name,
          set: {
            element: sql`excluded.element`,
            series: sql`excluded.series`,
            updatedAt: now
          }
        });
    } catch (error) {
      const sampleNames = extractSampleNames(chunk);
      const failure = createImportFailureResponse({
        type: IMPORT_TYPE,
        error,
        failedChunk: index + 1,
        chunkSize: chunk.length,
        sampleNames
      });

      console.error('[import/summons] batch upsert failed', {
        chunkIndex: failure.failedChunk,
        chunkSize: failure.chunkSize,
        sampleNames: failure.sampleNames,
        error: failure.details
      });

      return json(failure, { status: 500 });
    }
  }

  return json(createImportSuccessResponse({
    type: IMPORT_TYPE,
    received: body.rows.length,
    processed: toUpsert.length,
    chunks: upsertChunks.length,
    chunkSize: CHUNK_SIZE,
    durationMs: timer.durationMs()
  }));
};
