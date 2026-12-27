import { parseArgs } from 'util';

export const WIKI_USER_AGENT = 'mikhagbf-sync-tool/1.0 (+https://gbfroster.mikuy.my.id)';
export const WIKI_ENDPOINT = 'https://gbf.wiki/api.php';
export const IMPORT_BATCH_SIZE = 250;

export const CARGO_QUERY_PARAMS = {
  characters: {
    tables: 'characters',
    fields: 'id,name,element,rarity,series,_pageName=link',
    where: "rarity='SSR'"
  },
  weapons: {
    tables: 'weapons',
    fields: 'id,name,element,rarity,type,series,awakening',
    where: "rarity='SSR'"
  },
  summons: {
    tables: 'summons',
    fields: 'id,name,element,rarity,series',
    where: "rarity='SSR' OR rarity='SSR+'"
  }
} as const;

export const CARGO_IMAGE_FALLBACK_FIELDS = {
  characters: 'id,name,element,rarity,series',
  weapons: 'id,name',
  summons: 'id,name'
} as const;

export function chunkImportRows<T>(rows: T[], size = IMPORT_BATCH_SIZE) {
  if (!Number.isInteger(size) || size <= 0) throw new Error(`Invalid import batch size: ${size}`);
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) chunks.push(rows.slice(index, index + size));
  return chunks;
}

export type SyncType = 'characters' | 'weapons' | 'summons';

export function transformCargoToImportPayload(type: SyncType, cargoRows: unknown[]) {
  const formattedRows = cargoRows.map((row: any) => {
    const title = row?.title ?? row;
    return {
      title: {
        name: title?.name ?? title?.Page ?? title?._pageName ?? title?.link,
        element: title?.element,
        type: title?.type,
        series: title?.series,
        rarity: title?.rarity,
        awakening: title?.awakening,
        image: title?.image
      }
    };
  });

  return { rows: formattedRows };
}

export async function fetchWikiCargo(type: SyncType, delayMs = 1000) {
  const config = CARGO_QUERY_PARAMS[type];
  const allRows: any[] = [];
  let offset = 0;
  const limit = 500;
  let fields: string = config.fields;
  let usedImageFallback = false;

  while (true) {
    const url = new URL(WIKI_ENDPOINT);
    url.searchParams.set('action', 'cargoquery');
    url.searchParams.set('format', 'json');
    url.searchParams.set('tables', config.tables);
    url.searchParams.set('fields', fields);
    url.searchParams.set('where', config.where);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('offset', String(offset));

    const response = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Api-User-Agent': WIKI_USER_AGENT,
        'User-Agent': WIKI_USER_AGENT
      }
    });

    if (response.status === 403 || response.status === 503) {
      throw new Error(
        `gbf.wiki returned Cloudflare challenge (HTTP ${response.status}). Datacenter IP range detected. Please run this CLI scraper from a non-datacenter connection.`
      );
    }

    if (!response.ok) {
      throw new Error(`gbf.wiki fetch failed with status HTTP ${response.status}`);
    }

    const text = await response.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Failed to parse JSON response from gbf.wiki.');
    }

    if (json.error) {
      const isCargoRecoveryFailure = !usedImageFallback && fields === config.fields && json.error.code === 'internal_api_error_MediaWiki\\Exception\\MWException';
      if (isCargoRecoveryFailure) {
        usedImageFallback = true;
        fields = CARGO_IMAGE_FALLBACK_FIELDS[type];
        console.error(JSON.stringify({ event: 'wiki.cargo.query_fallback', type, tier: 'minimal-cargo', reason: 'MediaWiki MWException' }));
        continue;
      }
      throw new Error(`MediaWiki API error: ${json.error.info || json.error.code}`);
    }

    const rows = json.cargoquery ?? [];
    allRows.push(...rows);

    if (rows.length < limit) break;
    offset += limit;

    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return allRows;
}

export async function postImportPayload(targetUrl: string, type: SyncType, payload: { rows: any[] }, cookieOrToken?: string) {
  const endpoint = new URL(`/api/sync/import/${type}`, targetUrl).toString();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  if (cookieOrToken) {
    if (cookieOrToken.includes('=')) {
      headers['Cookie'] = cookieOrToken;
    } else {
      headers['Authorization'] = `Bearer ${cookieOrToken}`;
    }
  }

  const batches = chunkImportRows(payload.rows);
  let processed = 0;
  let received = 0;
  let result: Record<string, unknown> = {};

  for (const [index, rows] of batches.entries()) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ rows })
    });

    if (response.status === 401 || response.status === 403) {
      throw new Error(`Import rejected by ${endpoint} (HTTP ${response.status}). An authenticated session is required.`);
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(`Import failed with HTTP ${response.status} on batch ${index + 1}/${batches.length}: ${errorBody}`);
    }

    result = await response.json() as Record<string, unknown>;
    if (result.success !== true) throw new Error(`Import failed on batch ${index + 1}/${batches.length}: ${String(result.error ?? result.details ?? 'unknown error')}`);
    processed += Number(result.processed ?? 0);
    received += Number(result.received ?? rows.length);
  }

  return { ...result, received, processed, chunks: batches.length };
}

async function main() {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      type: { type: 'string', default: 'characters' },
      url: { type: 'string', default: process.env.TARGET_URL || 'http://localhost:3000' },
      token: { type: 'string', default: process.env.ADMIN_TOKEN || '' },
      delay: { type: 'string', default: '1000' }
    },
    strict: false
  });

  const type = values.type as SyncType;
  if (!['characters', 'weapons', 'summons'].includes(type)) {
    console.error('Invalid --type. Expected characters, weapons, or summons.');
    process.exit(1);
  }

  console.log(`[sync:wiki] Fetching ${type} Cargo query from gbf.wiki...`);
  const startedAt = Date.now();

  try {
    const cargoRows = await fetchWikiCargo(type, Number(values.delay) || 1000);
    console.log(`[sync:wiki] Fetched ${cargoRows.length} raw Cargo rows from gbf.wiki.`);

    const payload = transformCargoToImportPayload(type, cargoRows);
    console.log(`[sync:wiki] Posting transformed payload to ${values.url}/api/sync/import/${type}...`);

    const targetUrl = typeof values.url === 'string' ? values.url : 'http://localhost:3000';
    const result: any = await postImportPayload(targetUrl, type, payload, typeof values.token === 'string' ? values.token : undefined);

    const duration = ((Date.now() - startedAt) / 1000).toFixed(2);

    console.log('==================================================');
    console.log(`✓ Import Completed in ${duration}s`);
    console.log(`  Type:      ${type}`);
    console.log(`  Received:  ${result.received ?? payload.rows.length}`);
    console.log(`  Processed: ${result.processed ?? result.upserted ?? 0}`);
    console.log(`  Chunks:    ${result.chunks ?? 1}`);
    console.log('==================================================');
  } catch (error: any) {
    console.error(`\n✖ Sync Wiki CLI Error: ${error.message}`);
    process.exit(1);
  }
}

if (import.meta.main && !process.env.BUN_TEST) {
  await main();
}
