import { describe, expect, test } from 'bun:test';
import { CARGO_QUERY_PARAMS, fetchWikiCargo, postImportPayload, runLegacyCli, runSync, transformCargoToImportPayload } from '../scripts/sync-wiki';
import { syncImportSchemas, REGISTRY_SYNC_SCHEMA_VERSION, type RegistryPublication } from '../app/lib/validation/wiki-sync';
import type { AppDb } from '../app/lib/auth';
import * as schema from '../app/db/schema';
import {
  canonicalizeRegistryRecords,
  computeRegistryContentChecksum,
  computeRegistryPublicationId,
  normalizeRegistryRows
} from '../app/lib/registry-normalization';
import { getRegistrySyncStatus, importRegistryRows, publishRegistrySnapshot } from '../app/lib/services/sync';
import { createTestDb } from './helpers/test-db';

async function fetchFallbackPayload(type: 'weapons' | 'summons', values: Record<string, string>) {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    attempts++;
    if (attempts === 1) return Response.json({ error: { code: 'internal_api_error_MediaWiki\\Exception\\MWException' } });
    const fields = new URL(String(input)).searchParams.get('fields')?.split(',') ?? [];
    const title = Object.fromEntries(fields.map((field) => [field, values[field]]).filter(([, value]) => value !== undefined));
    return Response.json({ cargoquery: [{ title }] });
  }) as typeof fetch;
  try {
    return transformCargoToImportPayload(type, await fetchWikiCargo(type, 0));
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe('Sync Wiki CLI Payload Transformation', () => {
  test('transformCargoToImportPayload formats raw cargo query rows into import payload structure', () => {
    const rawCargoRows = [
      {
        title: {
          name: 'Zeta',
          element: 'Fire',
          rarity: 'SSR',
          series: 'Standard',
          image: 'Zeta.png',
          'style name': 'Grand'
        }
      },
      {
        title: {
          name: 'Ixaba',
          element: 'Fire',
          type: 'Katana',
          rarity: 'SSR',
          series: 'Primal',
          image: 'Ixaba.png'
        }
      }
    ];

    const result = transformCargoToImportPayload('characters', rawCargoRows);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].title.name).toBe('Zeta');
    expect(result.rows[0].title.element).toBe('Fire');
    expect(result.rows[0].title['style name']).toBe('Grand');
    expect(result.rows[1].title.name).toBe('Ixaba');
    expect(result.rows[1].title.type).toBe('Katana');
  });

  test('weapon fallback preserves the fields required for a valid import', async () => {
    const payload = await fetchFallbackPayload('weapons', { id: '201', name: 'Spatha', element: 'Fire', type: 'Sword', series: 'Omega' });
    expect(syncImportSchemas.weapons.safeParse(payload).success).toBe(true);
    expect(payload.rows[0]?.title).toMatchObject({ name: 'Spatha', element: 'Fire', type: 'Sword', series: 'Omega' });
  });

  test('summon fallback preserves element and series', async () => {
    const payload = await fetchFallbackPayload('summons', { id: '301', name: 'Colossus', element: 'Fire', series: 'Beast' });
    expect(syncImportSchemas.summons.safeParse(payload).success).toBe(true);
    expect(payload.rows[0]?.title).toMatchObject({ name: 'Colossus', element: 'Fire', series: 'Beast' });
  });

  test('uses low-volume Cargo fields', () => {
    expect(CARGO_QUERY_PARAMS).toEqual({
      characters: { tables: 'characters', fields: 'id,name,element,rarity,series,_pageName=link', where: "rarity='SSR'" },
      weapons: { tables: 'weapons', fields: 'id,name,element,rarity,type,series,awakening', where: "rarity='SSR'" },
      summons: { tables: 'summons', fields: 'id,name,element,rarity,series', where: "rarity='SSR' OR rarity='SSR+'" }
    });
  });

  test('submits one complete registry snapshot in one idempotent request', async () => {
    const originalFetch = globalThis.fetch;
    const requests: Array<{ url: string; body: string | undefined }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), body: init?.body as string | undefined });
      return Response.json({ success: true, received: 501, processed: 501 });
    }) as typeof fetch;
    try {
      const payload = { rows: Array.from({ length: 501 }, (_, index) => ({ title: { name: `Weapon ${index}` } })) };
      const result = await postImportPayload('https://staging.example', 'weapons', payload, 'A'.repeat(43));
      expect(requests).toHaveLength(1);
      expect(requests[0].url).toBe('https://staging.example/api/sync/import/weapons');
      expect(JSON.parse(requests[0].body ?? '{}').rows).toHaveLength(501);
      expect(result).toMatchObject({ received: 501, processed: 501 });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('does not follow an import redirect', async () => {
    let redirectedRequests = 0;
    let redirectLocation = '';
    const server = Bun.serve({
      port: 0,
      fetch(request) {
        if (new URL(request.url).pathname === '/capture') {
          redirectedRequests++;
          return Response.json({ success: true });
        }
        return new Response(null, {
          status: 307,
          headers: { Location: redirectLocation }
        });
      }
    });
    redirectLocation = `http://127.0.0.1:${server.port}/capture`;
    try {
      await expect(postImportPayload(`http://127.0.0.1:${server.port}`, 'weapons', { rows: [] }, 'A'.repeat(43)))
        .rejects.toThrow('HTTP 307');
      expect(redirectedRequests).toBe(0);
    } finally {
      server.stop(true);
    }
  });

  test('retries a transient submission and sends the identical snapshot', async () => {
    const originalFetch = globalThis.fetch;
    const bodies: string[] = [];
    let attempts = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      attempts++;
      bodies.push(String(init?.body));
      return attempts === 1
        ? new Response('', { status: 503, headers: { 'content-type': 'application/json', 'retry-after': '0' } })
        : Response.json({ success: true, received: 1, processed: 1 });
    }) as typeof fetch;
    try {
      const payload = { rows: [{ title: { name: 'Weapon' } }] };
      await postImportPayload('https://staging.example', 'weapons', payload, 'A'.repeat(43));
      expect(attempts).toBe(2);
      expect(bodies[1]).toBe(bodies[0]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('does not retry an access denial', async () => {
    const originalFetch = globalThis.fetch;
    let attempts = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, _init?: RequestInit) => {
      attempts++;
      return new Response('', { status: 403 });
    }) as typeof fetch;
    try {
      await expect(postImportPayload('https://staging.example', 'weapons', { rows: [] }, 'A'.repeat(43))).rejects.toThrow('authentication was rejected');
      expect(attempts).toBe(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('does not retry a Wiki challenge response', async () => {
    const originalFetch = globalThis.fetch;
    let attempts = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, _init?: RequestInit) => {
      attempts++;
      return new Response('<html>challenge</html>', { status: 429, headers: { 'content-type': 'text/html' } });
    }) as typeof fetch;
    try {
      await expect(fetchWikiCargo('characters', 0)).rejects.toThrow('challenge');
      expect(attempts).toBe(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('does not retry an HTML import challenge response', async () => {
    const originalFetch = globalThis.fetch;
    let attempts = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, _init?: RequestInit) => {
      attempts++;
      return new Response('<html>challenge</html>', { status: 429, headers: { 'content-type': 'text/html' } });
    }) as typeof fetch;
    try {
      await expect(postImportPayload('https://staging.example', 'weapons', { rows: [] }, 'A'.repeat(43))).rejects.toThrow('HTTP 429');
      expect(attempts).toBe(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('retries network failures and transient Wiki responses within the fixed attempt bound', async () => {
    const originalFetch = globalThis.fetch;
    let attempts = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, _init?: RequestInit) => {
      attempts++;
      if (attempts === 1) throw new Error('synthetic network failure');
      if (attempts === 2) return new Response('', { status: 503, headers: { 'content-type': 'application/json', 'retry-after': '0' } });
      return Response.json({ cargoquery: [{ title: { name: 'Alexiel' } }] });
    }) as typeof fetch;
    try {
      expect(await fetchWikiCargo('characters', 0)).toHaveLength(1);
      expect(attempts).toBe(3);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('dry-run retrieves and transforms rows without an import request', async () => {
    const originalFetch = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return Response.json({ cargoquery: [{ title: { name: 'Alexiel', element: 'Earth', series: 'Grand' } }] });
    }) as typeof fetch;
    try {
      const result = await runSync({ type: 'characters', targetUrl: 'https://staging.example', dryRun: true, delayMs: 0 });
      expect(result).toMatchObject({ type: 'characters', rows: 1, dryRun: true });
      expect(urls).toHaveLength(1);
      expect(urls[0]).toContain('action=cargoquery');
      expect(urls[0]).not.toContain('/api/sync/import/');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('legacy staging mode rejects an unconfigured target before Wiki or API requests', async () => {
    const originalFetch = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return Response.json({ cargoquery: [{ title: { name: 'Legacy Character', element: 'Fire', rarity: 'SSR', series: 'Standard' } }] });
    }) as typeof fetch;
    try {
      await expect(runLegacyCli({
        type: 'characters',
        url: 'https://collector.example',
        env: 'staging',
        delay: '0',
        'dry-run': true
      })).rejects.toThrow('configured staging origin');
      expect(urls).toHaveLength(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('legacy direct target remains usable when no environment is specified', async () => {
    const originalFetch = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return Response.json({ cargoquery: [{ title: { name: 'Legacy Character', element: 'Fire', rarity: 'SSR', series: 'Standard' } }] });
    }) as typeof fetch;
    try {
      const result = await runLegacyCli({
        type: 'characters',
        url: 'https://collector.example',
        delay: '0',
        'dry-run': true
      });
      expect(result).toMatchObject({ type: 'characters', rows: 1, dryRun: true });
      expect(urls).toHaveLength(1);
      expect(urls[0]).toContain('action=cargoquery');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('stops before submission when transformed Wiki rows fail registry validation', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({ cargoquery: [{ title: { element: 'Fire' } }] })) as typeof fetch;
    try {
      await expect(runSync({ type: 'characters', targetUrl: 'https://staging.example', dryRun: true, delayMs: 0 })).rejects.toThrow('failed registry validation');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test.each([0, 17, 3000, 3001])('bounds a Wiki catalog of %i rows', async (total) => {
  const originalFetch = globalThis.fetch;
  const sizes: number[] = [];
  globalThis.fetch = (async (input) => {
    const url = new URL(String(input));
    const offset = Number(url.searchParams.get('offset'));
    const size = Number(url.searchParams.get('limit'));
    sizes.push(size);
    return Response.json({
      cargoquery: Array.from({ length: Math.max(0, Math.min(size, total - offset)) }, (_, i) => ({
        title: { name: `Fixture ${offset + i}` }
      }))
    });
  }) as typeof fetch;
  try {
    if (total > 3000) await expect(fetchWikiCargo('characters', 0)).rejects.toThrow('exceeds 3000');
    else expect(await fetchWikiCargo('characters', 0)).toHaveLength(total);
    expect(sizes).toEqual(total < 500 ? [500] : [500, 500, 500, 500, 500, 500, 1]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects a repeated full page before it can produce a snapshot', async () => {
  const originalFetch = globalThis.fetch;
  const page = Array.from({ length: 500 }, (_, id) => ({ title: { id } }));
  globalThis.fetch = (async (_input: RequestInfo | URL) => Response.json({ cargoquery: page })) as typeof fetch;
  try {
    await expect(fetchWikiCargo('summons', 0)).rejects.toThrow('same full page twice');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a single-registry CLI fetch cannot publish over a newer registry revision', async () => {
  const originalFetch = globalThis.fetch;
  const db = createTestDb() as unknown as AppDb;
  const target = 'https://staging.example';
  const newerRows = [{ title: { name: 'Race Weapon', element: 'Water', type: 'Staff', series: 'Omega' } }];
  const staleCargoRows = [{ title: { name: 'Race Weapon', element: 'Fire', type: 'Sword', series: 'Primal' } }];
  const normalized = canonicalizeRegistryRecords('weapons', normalizeRegistryRows('weapons', newerRows, { now: 1 }));
  const checksum = await computeRegistryContentChecksum('weapons', normalized);
  const newerPublication = {
    id: await computeRegistryPublicationId({
      registry: 'weapons',
      schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
      contentChecksum: checksum,
      targetOrigin: target,
      expectedRevision: 0
    }),
    registry: 'weapons' as const,
    schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
    contentChecksum: checksum,
    recordCount: normalized.length,
    expectedRevision: 0,
    targetOrigin: target
  } satisfies RegistryPublication;
  let newerCommitted = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin === target && (init?.method ?? 'GET') === 'GET') {
      const status = await getRegistrySyncStatus(db, 'weapons');
      return Response.json({ success: true, target: { origin: target }, ...status });
    }
    if (url.origin === 'https://gbf.wiki') {
      if (!newerCommitted) {
        const result = await publishRegistrySnapshot(db, 'weapons', newerPublication, newerRows, target);
        expect(result.status).toBe('COMMITTED');
        newerCommitted = true;
      }
      return Response.json({ cargoquery: staleCargoRows.map((row) => ({ title: row.title })) });
    }
    if (url.origin === target && init?.method === 'POST') {
      const payload = JSON.parse(String(init.body)) as { rows: typeof staleCargoRows; publication?: Parameters<typeof publishRegistrySnapshot>[2] };
      if (!payload.publication) {
        await importRegistryRows(db, 'weapons', payload.rows);
        return Response.json({ success: true, processed: payload.rows.length });
      }
      const result = await publishRegistrySnapshot(db, 'weapons', payload.publication, payload.rows, target);
      return Response.json(result, { status: result.status === 'CONFLICT' ? 409 : 200 });
    }
    throw new Error(`Unexpected test request: ${init?.method ?? 'GET'} ${url}`);
  }) as typeof fetch;

  try {
    let failure: unknown;
    try {
      await runSync({
        type: 'weapons',
        targetUrl: target,
        bearerToken: 'synthetic-test-token',
        delayMs: 0
      });
    } catch (error) {
      failure = error;
    }
    expect(await db.select().from(schema.weapons)).toMatchObject([
      { name: 'Race Weapon', element: 'Water', type: 'Staff', series: 'Omega' }
    ]);
    expect(failure).toMatchObject({ code: 'revision_conflict' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a single-registry CLI fetch cannot publish over a concurrent legacy import', async () => {
  const originalFetch = globalThis.fetch;
  const db = createTestDb() as unknown as AppDb;
  const target = 'https://staging.example';
  const newerRows = [{ title: { name: 'Race Weapon', element: 'Water', type: 'Staff', series: 'Omega' } }];
  const staleCargoRows = [{ title: { name: 'Race Weapon', element: 'Fire', type: 'Sword', series: 'Primal' } }];
  let legacyImported = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin === target && (init?.method ?? 'GET') === 'GET') {
      const status = await getRegistrySyncStatus(db, 'weapons');
      return Response.json({ success: true, target: { origin: target }, ...status });
    }
    if (url.origin === 'https://gbf.wiki') {
      if (!legacyImported) {
        await importRegistryRows(db, 'weapons', newerRows);
        legacyImported = true;
      }
      return Response.json({ cargoquery: staleCargoRows.map((row) => ({ title: row.title })) });
    }
    if (url.origin === target && init?.method === 'POST') {
      const payload = JSON.parse(String(init.body)) as {
        rows: typeof staleCargoRows;
        publication?: Parameters<typeof publishRegistrySnapshot>[2];
      };
      expect(payload.publication).toBeDefined();
      const result = await publishRegistrySnapshot(db, 'weapons', payload.publication!, payload.rows, target);
      return Response.json(result, { status: result.status === 'CONFLICT' ? 409 : 200 });
    }
    throw new Error(`Unexpected test request: ${init?.method ?? 'GET'} ${url}`);
  }) as typeof fetch;

  try {
    let failure: unknown;
    try {
      await runSync({ type: 'weapons', targetUrl: target, bearerToken: 'synthetic-test-token', delayMs: 0 });
    } catch (error) {
      failure = error;
    }
    expect(await db.select().from(schema.weapons)).toMatchObject([
      { name: 'Race Weapon', element: 'Water', type: 'Staff', series: 'Omega' }
    ]);
    expect(failure).toMatchObject({ code: 'revision_conflict' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('single-registry CLI publication retry replays one idempotent receipt', async () => {
  const originalFetch = globalThis.fetch;
  const db = createTestDb() as unknown as AppDb;
  const target = 'https://staging.example';
  const bodies: string[] = [];
  let attempts = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin === target && (init?.method ?? 'GET') === 'GET') {
      const status = await getRegistrySyncStatus(db, 'weapons');
      return Response.json({ success: true, target: { origin: target }, ...status });
    }
    if (url.origin === 'https://gbf.wiki') {
      return Response.json({ cargoquery: [{ title: { name: 'Retry Weapon', element: 'Fire', type: 'Sword', series: 'Omega' } }] });
    }
    if (url.origin === target && init?.method === 'POST') {
      attempts++;
      bodies.push(String(init.body));
      const payload = JSON.parse(String(init.body)) as { rows: Array<{ title: { name: string } }>; publication?: Parameters<typeof publishRegistrySnapshot>[2] };
      if (!payload.publication) {
        await importRegistryRows(db, 'weapons', payload.rows);
        return attempts === 1
          ? new Response('', { status: 503, headers: { 'retry-after': '0' } })
          : Response.json({ success: true, processed: payload.rows.length });
      }
      const result = await publishRegistrySnapshot(db, 'weapons', payload.publication, payload.rows, target);
      return attempts === 1
        ? new Response('', { status: 503, headers: { 'retry-after': '0' } })
        : Response.json(result);
    }
    throw new Error(`Unexpected test request: ${init?.method ?? 'GET'} ${url}`);
  }) as typeof fetch;

  try {
    const result = await runSync({
      type: 'weapons',
      targetUrl: target,
      bearerToken: 'synthetic-test-token',
      delayMs: 0
    });
    expect((result as { status?: unknown }).status).toBe('ALREADY_COMMITTED');
    expect(attempts).toBe(2);
    expect(bodies[1]).toBe(bodies[0]);
    expect(await db.select().from(schema.registrySyncReceipts)).toHaveLength(1);
    expect(await db.select().from(schema.weapons)).toHaveLength(1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
