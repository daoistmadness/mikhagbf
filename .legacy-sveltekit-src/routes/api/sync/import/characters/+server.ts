import { sql } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { characters } from '../../../../../../schema';
import { buildCharacterDisplayName, mapCharacterVersion, mapElement } from '$lib/utils';
import { normalizeCharacterWikiDetailsPayload, type CharacterWikiDetails } from '$lib/wiki-character-details';
import {
  chunkArray,
  createImportFailureResponse,
  createImportSuccessResponse,
  createImportTimer,
  extractSampleNames
} from '$lib/server/sync/import-utils';
import { apiError } from '$lib/server/api-response';

const IMPORT_TYPE = 'characters';
const CHUNK_SIZE = 10;

type CargoCharacterTitle = {
  id?: string | null;
  name?: string | null;
  link?: string | null;
  _pageName?: string | null;
  element?: string | null;
  rarity?: string | null;
  series?: string | null;
  style_name?: string | null;
  'style name'?: string | null;
  wiki_details?: CharacterWikiDetails | null;
  wikiDetails?: CharacterWikiDetails | null;
};

type CargoCharacterRow = {
  title?: CargoCharacterTitle;
  wiki_details?: CharacterWikiDetails | null;
  wikiDetails?: CharacterWikiDetails | null;
  image_file?: string | null;
  image_url?: string | null;
  image_synced_at?: number | null;
};

type ImportBody = {
  rows: CargoCharacterRow[];
};


export const POST: RequestHandler = async ({ request, platform, locals }) => {
  try {
    const timer = createImportTimer();
    const env = platform?.env;
    if (!env?.DB) {
      console.error('[import/characters] D1 binding missing');
      return json({ success: false, error: 'D1 binding "DB" is not configured.' }, { status: 500 });
    }

    // Admin authorization check
    const adminUserId = env.ADMIN_USER_ID;
    if (!adminUserId || locals?.user?.id !== adminUserId) {
      return apiError(403, 'FORBIDDEN', 'Administrator privileges required.');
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

    const toUpsert: (typeof characters.$inferInsert)[] = [];

    for (const row of body.rows) {
      const title = row.title;
      const mappedName = buildCharacterDisplayName({
        name: title?.name,
        link: title?.link,
        pageName: title?._pageName,
        series: title?.series,
        styleName: title?.['style name'] ?? title?.style_name
      });
      if (!mappedName) continue;
      if (seenNames.has(mappedName)) continue;
      seenNames.add(mappedName);

      const mappedElement = mapElement(title?.element);
      const mappedVersion = mapCharacterVersion(title?.series);
      const wikiDetails = normalizeCharacterWikiDetailsPayload(
        title?.wiki_details ?? title?.wikiDetails ?? row.wiki_details ?? row.wikiDetails
      );

      const upsertItem: any = {
        name: mappedName,
        element: mappedElement,
        version: mappedVersion,
        wikiDetails,
        createdAt: now,
        updatedAt: now
      };

      if (row.image_file !== undefined) upsertItem.imageFile = row.image_file;
      if (row.image_url !== undefined) upsertItem.imageUrl = row.image_url;
      if (row.image_synced_at !== undefined) upsertItem.imageSyncedAt = row.image_synced_at;

      toUpsert.push(upsertItem);
    }

    const upsertChunks = chunkArray(toUpsert, CHUNK_SIZE);
    for (const [index, chunk] of upsertChunks.entries()) {
      try {
        await db
          .insert(characters)
          .values(chunk)
          .onConflictDoUpdate({
            target: characters.name,
            set: {
              element: sql`excluded.element`,
              version: sql`excluded.version`,
              wikiDetails: sql`coalesce(excluded.wiki_details, ${characters.wikiDetails})`,
              imageFile: sql`coalesce(excluded.image_file, ${characters.imageFile})`,
              imageUrl: sql`coalesce(excluded.image_url, ${characters.imageUrl})`,
              imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${characters.imageSyncedAt})`,
              updatedAt: now
            }
          });
      } catch (error: any) {
        const sampleNames = extractSampleNames(chunk);
        const failure = createImportFailureResponse({
          type: IMPORT_TYPE,
          error,
          failedChunk: index + 1,
          chunkSize: chunk.length,
          sampleNames
        });

        console.error('[import/characters] batch upsert failed', {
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
  } catch (err: any) {
    console.error('[import/characters] CRITICAL ERROR', err.message || err);
    return json({ success: false, error: err.message || 'Internal Error' }, { status: 500 });
  }
};

