import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppDb } from '../app/lib/auth';
import {
  canonicalizeRegistryRecords,
  computeRegistryPublicationId,
  computeRegistryContentChecksum,
  normalizeRegistryRows,
  type RegistryImportRow,
  type RegistryImportType
} from '../app/lib/registry-normalization';
import { createWeapon } from '../app/lib/services/inventory';
import { getRegistrySyncStatus, publishRegistrySnapshot } from '../app/lib/services/sync';
import { STAGE_PUBLIC_SITE_URLS } from '../app/lib/runtime-identity';
import { REGISTRY_SYNC_SCHEMA_VERSION, syncImportSchemas, type RegistryPublication } from '../app/lib/validation/wiki-sync';
import {
  SnapshotStore,
  createPublicationId,
  prepareSnapshots,
  previewSnapshots,
  publishPreparedSnapshots,
  resolveSyncTarget,
  resumePublishing,
  validateSnapshotObject,
  type PublicationIntent,
  type SyncType
} from '../scripts/sync-wiki';
import { createD1BatchTestDb, createTestDb } from './helpers/test-db';

const tempDirs: string[] = [];
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function tempStore(options: { retention?: number; budgetBytes?: number; now?: () => number } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'mikhagbf-sync-test-'));
  tempDirs.push(dir);
  return { dir, store: new SnapshotStore({ rootDir: dir, ...options }) };
}

const TOKEN = 'A'.repeat(43);

function asAppDb(db: ReturnType<typeof createTestDb>): AppDb {
  return db as unknown as AppDb;
}

const fixtureRows: Record<RegistryImportType, RegistryImportRow[]> = {
  characters: [
    { title: { name: 'Alexiel', element: 'Earth', series: 'Grand' } },
    { title: { name: 'Alexiel', element: 'Earth', series: 'Summer' } }
  ],
  weapons: [
    { title: { name: 'Ixaba', element: 'Fire', type: 'Katana', series: 'Primal' } },
    { title: { name: 'Joyeuse', element: 'Wind', type: 'Sword', series: 'Other' } }
  ],
  summons: [
    { title: { name: 'Tiamat Omega', element: 'Wind', series: 'Omega' } }
  ]
};

function normalizedFixture(type: SyncType, rows = fixtureRows[type]) {
  return canonicalizeRegistryRecords(type, normalizeRegistryRows(type, rows, { now: 1 }));
}

async function seedSnapshots(store: SnapshotStore) {
  for (const type of ['characters', 'weapons', 'summons'] as const) {
    await store.writeSnapshot(type, normalizedFixture(type));
  }
}

function walkFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(path) : [path];
  });
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

async function createSyncServer(options: {
  db: ReturnType<typeof createTestDb>;
  token: string;
  onPublication?: (type: SyncType, publicationId: string, expectedRevision: number) => void;
}) {
  const modes = {
    failPost: new Set<SyncType>(),
    commitThenFail: new Set<SyncType>(),
    redirectPostTo: null as string | null,
    redirectGetTo: null as string | null
  };
  const counts = { get: {} as Record<string, number>, post: {} as Record<string, number> };
  const publications: Array<{ type: SyncType; publicationId: string; expectedRevision: number }> = [];
  const server = Bun.serve({
    port: 0,
    async fetch(request): Promise<Response> {
      const url = new URL(request.url);
      const match = /^\/api\/sync\/import\/(characters|weapons|summons)$/.exec(url.pathname);
      if (!match) return new Response('not found', { status: 404 });
      const type = match[1] as SyncType;
      if (request.headers.get('authorization') !== `Bearer ${options.token}`) {
        return jsonResponse({ success: false, error: 'unauthorized' }, 401);
      }
      const requestOrigin: string = `http://127.0.0.1:${server.port}`;
      if (request.method === 'GET') {
        counts.get[type] = (counts.get[type] ?? 0) + 1;
        if (modes.redirectGetTo) return new Response(null, { status: 307, headers: { Location: modes.redirectGetTo } });
        const status = await getRegistrySyncStatus(asAppDb(options.db), type, url.searchParams.get('publicationId') ?? undefined);
        return jsonResponse({
          success: true,
          type,
          target: { origin: requestOrigin },
          revision: status.revision,
          contentChecksum: status.contentChecksum,
          publicationId: status.publicationId,
          targetOrigin: status.targetOrigin,
          receipt: status.receipt
        });
      }
      if (request.method === 'POST') {
        counts.post[type] = (counts.post[type] ?? 0) + 1;
        if (modes.redirectPostTo) return new Response(null, { status: 307, headers: { Location: modes.redirectPostTo } });
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ success: false, error: 'invalid json' }, 400);
        }
        const parsed = syncImportSchemas[type].safeParse(body);
        if (!parsed.success || !parsed.data.publication) {
          return jsonResponse({ success: false, status: 'INVALID', error: 'invalid publication payload' }, 400);
        }
        const publication = parsed.data.publication;
        publications.push({ type, publicationId: publication.id, expectedRevision: publication.expectedRevision });
        options.onPublication?.(type, publication.id, publication.expectedRevision);
        if (modes.failPost.has(type)) {
          return new Response('synthetic outage', {
            status: 503,
            headers: { 'content-type': 'application/json', 'retry-after': '0' }
          });
        }
        if (modes.commitThenFail.has(type)) {
          await publishRegistrySnapshot(asAppDb(options.db), type, publication, parsed.data.rows as RegistryImportRow[], requestOrigin);
          return new Response('synthetic lost response', {
            status: 503,
            headers: { 'content-type': 'application/json', 'retry-after': '0' }
          });
        }
        const result = await publishRegistrySnapshot(asAppDb(options.db), type, publication, parsed.data.rows as RegistryImportRow[], requestOrigin);
        if (result.status === 'COMMITTED' || result.status === 'ALREADY_COMMITTED' || result.status === 'UNCHANGED') {
          return jsonResponse(result);
        }
        if (result.status === 'CONFLICT') {
          return jsonResponse({
            success: false,
            status: 'CONFLICT',
            type,
            error: result.error,
            code: 'CONFLICT',
            reason: result.code,
            publicationId: result.publicationId,
            currentRevision: result.currentRevision,
            currentChecksum: result.currentChecksum ?? null
          }, 409);
        }
        return jsonResponse({
          success: false,
          status: 'INVALID',
          type,
          error: result.error,
          code: 'VALIDATION_ERROR',
          reason: result.code
        }, 400);
      }
      return new Response('method not allowed', { status: 405 });
    }
  });
  return {
    server,
    modes,
    counts,
    publications,
    origin: `http://127.0.0.1:${server.port}`
  };
}

describe('durable local snapshot store', () => {
  test('writes deterministic, validated snapshots with atomic files', async () => {
    const { dir, store } = tempStore();
    const forward = normalizedFixture('characters');
    const reversed = normalizedFixture('characters', [...fixtureRows.characters].reverse());
    expect(await computeRegistryContentChecksum('characters', forward)).toBe(await computeRegistryContentChecksum('characters', reversed));

    const snapshot = await store.writeSnapshot('characters', forward);
    expect(snapshot.file).toMatch(/^\d+-[0-9a-f]{16}\.json$/);
    expect(snapshot.recordCount).toBe(2);
    expect(snapshot.contentChecksum).toMatch(/^[0-9a-f]{64}$/);
    expect(snapshot.schemaVersion).toBe(REGISTRY_SYNC_SCHEMA_VERSION);
    const stored = JSON.parse(readFileSync(join(dir, 'snapshots', 'characters', snapshot.file!), 'utf8')) as { records: Array<{ name: string }>; schemaVersion: number; registry: string; recordCount: number; contentChecksum: string };
    expect(stored).toMatchObject({
      schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
      registry: 'characters',
      recordCount: 2,
      contentChecksum: snapshot.contentChecksum
    });
    expect(stored.records.map(record => record.name).sort()).toEqual(['Alexiel (Grand)', 'Alexiel (Summer)']);
    expect(walkFiles(dir).some((file) => file.includes('.tmp-'))).toBe(false);
    expect((await store.readLatestSnapshot('characters'))?.contentChecksum).toBe(snapshot.contentChecksum);
  });

  test('retains the last valid snapshot when newer files are corrupt or tampered, and rejects invalid writes', async () => {
    const { dir, store } = tempStore();
    const valid = await store.writeSnapshot('weapons', normalizedFixture('weapons'));
    const registryDir = join(dir, 'snapshots', 'weapons');

    writeFileSync(join(registryDir, '9999999999999-corrupt.json'), '{"not valid json"');
    const tamperedPath = join(registryDir, '9999999999998-tampered.json');
    const tampered = JSON.parse(readFileSync(join(registryDir, valid.file!), 'utf8'));
    tampered.createdAt = 9_999_999_999_998;
    tampered.records[0].element = 'Water';
    writeFileSync(tamperedPath, JSON.stringify(tampered));

    expect((await store.listValidSnapshots('weapons')).map((snapshot) => snapshot.file)).toEqual([valid.file]);
    expect((await store.readLatestSnapshot('weapons'))?.contentChecksum).toBe(valid.contentChecksum);
    await expect(store.readSnapshotFile('weapons', '9999999999998-tampered.json')).rejects.toThrow('checksum');
    await expect(validateSnapshotObject('weapons', { ...tampered, registry: 'summons' })).rejects.toThrow('registry');

    await expect(store.writeSnapshot('weapons', [{ name: '', element: 'Fire', type: 'Sword', series: 'Omega' }] as never)).rejects.toThrow();
    expect((await store.listValidSnapshots('weapons')).map((snapshot) => snapshot.file)).toEqual([valid.file]);
  });

  test('enforces snapshot retention and the byte budget while preserving the newest valid snapshot', async () => {
    const { store } = tempStore({ retention: 2 });
    for (const name of ['Weapon A', 'Weapon B', 'Weapon C']) {
      await store.writeSnapshot('weapons', normalizedFixture('weapons', [{ title: { name, element: 'Fire', type: 'Sword', series: 'Omega' } }]));
    }
    const retained = await store.listValidSnapshots('weapons');
    expect(retained).toHaveLength(2);
    expect(retained[0].records[0].name).toBe('Weapon C');
    expect(retained[1].records[0].name).toBe('Weapon B');

    const { store: budgetStore } = tempStore({ retention: 3, budgetBytes: 1 });
    const big = normalizedFixture('summons', [{ title: { name: `Summon ${'x'.repeat(120)}`, element: 'Wind', series: 'Omega' } }]);
    await budgetStore.writeSnapshot('summons', big);
    await budgetStore.writeSnapshot('summons', normalizedFixture('summons', [{ title: { name: 'Second Summon', element: 'Water', series: 'Omega' } }]));
    const budgeted = await budgetStore.listValidSnapshots('summons');
    expect(budgeted).toHaveLength(1);
    expect(budgeted[0].records[0].name).toBe('Second Summon');
  });

  test('preserves a possibly pinned snapshot when its publication intent is unreadable', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mikhagbf-sync-test-'));
    try {
      const store = new SnapshotStore({ rootDir: dir, retention: 1 });
      const pinnedSnapshot = await store.writeSnapshot('weapons', normalizedFixture('weapons', [
        { title: { name: 'Pinned Snapshot', element: 'Fire', type: 'Sword', series: 'Omega' } }
      ]));
      const pinnedFile = pinnedSnapshot.file!;
      const intent: PublicationIntent = {
        schemaVersion: 1,
        registry: 'weapons',
        publicationId: 'pub_unresolved00000000000000000',
        targetOrigin: 'https://staging.example',
        snapshotFile: pinnedFile,
        snapshotChecksum: pinnedSnapshot.contentChecksum,
        recordCount: pinnedSnapshot.recordCount,
        expectedRevision: 0,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      store.writeIntent(intent);
      const newerSnapshot = await store.writeSnapshot('weapons', normalizedFixture('weapons', [
        { title: { name: 'Newer Snapshot', element: 'Water', type: 'Staff', series: 'Omega' } }
      ]));
      const newerFile = newerSnapshot.file!;
      const snapshotDirectory = join(dir, 'snapshots', 'weapons');
      expect(readdirSync(snapshotDirectory).sort()).toEqual([pinnedFile, newerFile].sort());

      writeFileSync(join(dir, 'intents', 'weapons.json'), '{invalid json');

      const beforeRejectedWrite = readdirSync(snapshotDirectory).sort();
      await expect(store.writeSnapshot('weapons', normalizedFixture('weapons', [
        { title: { name: 'Rejected While Intent Is Unreadable', element: 'Fire', type: 'Axe', series: 'Omega' } }
      ]))).rejects.toThrow();
      expect(readdirSync(snapshotDirectory).sort()).toEqual(beforeRejectedWrite);

      let pruneError: unknown;
      try {
        await store.prune();
      } catch (error) {
        pruneError = error;
      }
      expect(readdirSync(snapshotDirectory)).toContain(pinnedFile);
      expect(pruneError).toBeInstanceOf(Error);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('creates stable publication identities and enforces target environment authorization', async () => {
    const identity = { registry: 'characters' as const, schemaVersion: 1, contentChecksum: 'a'.repeat(64), targetOrigin: 'https://staging.example', expectedRevision: 0 };
    const first = createPublicationId(identity);
    const second = createPublicationId(identity);
    const changed = createPublicationId({ registry: 'characters', schemaVersion: 1, contentChecksum: 'b'.repeat(64), targetOrigin: 'https://staging.example', expectedRevision: 0 });
    const otherTarget = createPublicationId({ registry: 'characters', schemaVersion: 1, contentChecksum: 'a'.repeat(64), targetOrigin: 'https://other.example', expectedRevision: 0 });
    const changedRevision = createPublicationId({ ...identity, expectedRevision: 1 });
    expect(first).toBe(second);
    expect(first).not.toBe(changed);
    expect(first).not.toBe(otherTarget);
    expect(first).not.toBe(changedRevision);
    expect(first).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(await computeRegistryPublicationId(identity)).toBe(first);

    expect(resolveSyncTarget({ environment: {} }).environment).toBe('staging');
    expect(resolveSyncTarget({ environment: {} }).origin).toBe(STAGE_PUBLIC_SITE_URLS.staging);
    expect(() => resolveSyncTarget({ env: 'production', environment: {} })).toThrow('MIKHAGBF_SYNC_ALLOW_PRODUCTION=1');
    expect(() => resolveSyncTarget({ url: STAGE_PUBLIC_SITE_URLS.production, environment: {} })).toThrow('MIKHAGBF_SYNC_ALLOW_PRODUCTION=1');
    expect(() => resolveSyncTarget({ env: 'staging', url: STAGE_PUBLIC_SITE_URLS.production, environment: { MIKHAGBF_SYNC_ALLOW_PRODUCTION: '1' } })).toThrow('configured staging origin');
    expect(() => resolveSyncTarget({ env: 'staging', url: 'https://collector.example', environment: {} })).toThrow('configured staging origin');
    expect(() => resolveSyncTarget({ env: '', url: 'https://collector.example', environment: {} })).toThrow('Expected --env to be staging or production.');
    expect(resolveSyncTarget({
      env: 'staging',
      url: 'https://custom-staging.example',
      environment: { MIKHAGBF_SYNC_STAGING_URL: 'https://custom-staging.example' }
    })).toEqual({ environment: 'staging', origin: 'https://custom-staging.example' });
    expect(() => resolveSyncTarget({ env: 'production', url: 'https://staging.example', environment: { MIKHAGBF_SYNC_ALLOW_PRODUCTION: '1' } })).toThrow('Production publishing must target');
    expect(resolveSyncTarget({
      env: 'production',
      environment: {
        MIKHAGBF_SYNC_ALLOW_PRODUCTION: '1',
        MIKHAGBF_SYNC_PRODUCTION_URL: STAGE_PUBLIC_SITE_URLS.production
      }
    })).toEqual({ environment: 'production', origin: STAGE_PUBLIC_SITE_URLS.production });
    expect(() => resolveSyncTarget({ environment: {}, requireUrl: true })).toThrow('TARGET_URL');
  });
});

describe('prepare, publish, resume, and recovery workflow', () => {
  test('resume refuses an unresolved intent for an unconfigured origin before sending the bearer', async () => {
    const { store } = tempStore();
    const snapshot = await store.writeSnapshot('weapons', normalizedFixture('weapons'));
    const targetOrigin = 'https://collector.example';
    store.writeIntent({
      schemaVersion: 1,
      registry: 'weapons',
      publicationId: createPublicationId({
        registry: 'weapons',
        schemaVersion: snapshot.schemaVersion,
        contentChecksum: snapshot.contentChecksum,
        targetOrigin,
        expectedRevision: 0
      }),
      targetOrigin,
      snapshotFile: snapshot.file!,
      snapshotChecksum: snapshot.contentChecksum,
      recordCount: snapshot.recordCount,
      expectedRevision: 0,
      status: 'UNKNOWN',
      outcome: 'UNKNOWN',
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    const originalFetch = globalThis.fetch;
    let requests = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, _init?: RequestInit) => {
      requests++;
      return Response.json({ success: true, status: 'COMMITTED' });
    }) as typeof fetch;
    try {
      await expect(resumePublishing({ store, bearerToken: TOKEN, types: ['weapons'], environment: {} })).rejects.toThrow('configured staging origin');
      expect(requests).toBe(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('prepare fetches, normalizes, and validates all three registries before storing snapshots; failures keep prior valid snapshots', async () => {
    const { store } = tempStore();
    const originalFetch = globalThis.fetch;
    let failWeapons = false;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const tables = url.searchParams.get('tables');
      if (failWeapons && tables === 'weapons') {
        return new Response('<html>challenge</html>', { status: 403, headers: { 'content-type': 'text/html' } });
      }
      const rows = tables === 'characters' ? fixtureRows.characters
        : tables === 'weapons' ? fixtureRows.weapons
          : fixtureRows.summons;
      return jsonResponse({ cargoquery: rows });
    }) as typeof fetch;
    try {
      const prepared = await prepareSnapshots({ store, delayMs: 0 });
      expect(prepared.snapshots.map((snapshot) => snapshot.type)).toEqual(['characters', 'weapons', 'summons']);
      expect(prepared.snapshots.every((snapshot) => snapshot.contentChecksum.length === 64 && snapshot.recordCount >= 1)).toBe(true);
      const before = await Promise.all((['characters', 'weapons', 'summons'] as const).map((type) => store.readLatestSnapshot(type)));
      expect(before.every((snapshot) => snapshot !== null)).toBe(true);

      failWeapons = true;
      await expect(prepareSnapshots({ store, delayMs: 0 })).rejects.toThrow('challenge');
      const after = await Promise.all((['characters', 'weapons', 'summons'] as const).map((type) => store.readLatestSnapshot(type)));
      expect(after[0]?.contentChecksum).toBe(before[0]?.contentChecksum);
      expect(after[0]?.file).toBe(before[0]?.file);
      expect(after[1]?.contentChecksum).toBe(before[1]?.contentChecksum);
      expect(after[1]?.file).toBe(before[1]?.file);
      expect(after[2]?.contentChecksum).toBe(before[2]?.contentChecksum);
      expect(after[2]?.file).toBe(before[2]?.file);
      expect((await store.listValidSnapshots('weapons')).length).toBeGreaterThanOrEqual(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('publish requires all prepared registries and persists IN_FLIGHT intent before sending', async () => {
    const { store } = tempStore();
    const { db } = createD1BatchTestDb();
    const syncServer = await createSyncServer({
      db,
      token: TOKEN,
      onPublication: (type, publicationId, expectedRevision) => {
        expect(store.readIntent(type)).toMatchObject({
          publicationId,
          expectedRevision,
          status: 'IN_FLIGHT'
        });
      }
    });
    try {
      await expect(publishPreparedSnapshots({
        store,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN
      })).rejects.toThrow('No valid prepared snapshot');
      expect(syncServer.counts.get).toEqual({});

      await store.writeSnapshot('characters', normalizedFixture('characters'));
      await expect(publishPreparedSnapshots({
        store,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN
      })).rejects.toThrow('No valid prepared snapshot');
      expect(syncServer.counts.post).toEqual({});

      await seedSnapshots(store);
      const published = await publishPreparedSnapshots({
        store,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN
      });
      expect(published.allConfirmed).toBe(true);
      expect(published.results.characters.status).toBe('COMMITTED');
      expect(published.results.weapons.status).toBe('COMMITTED');
      expect(published.results.summons.status).toBe('COMMITTED');
      expect(syncServer.counts.get).toEqual({ characters: 1, weapons: 1, summons: 1 });
      expect(syncServer.counts.post).toEqual({ characters: 1, weapons: 1, summons: 1 });
      for (const type of ['characters', 'weapons', 'summons'] as const) {
        expect(store.readIntent(type)).toMatchObject({ status: 'CONFIRMED', confirmedRevision: 1 });
      }
      for (const file of walkFiles(store.rootDir)) {
        expect(readFileSync(file, 'utf8')).not.toContain(TOKEN);
      }

      const preview = await previewSnapshots({ store, targetOrigin: syncServer.origin });
      expect(preview.snapshots).toMatchObject({
        characters: { recordCount: 2 },
        weapons: { publicationId: expect.stringMatching(/^pub_/) }
      });
      expect(preview.intents).toMatchObject({ characters: { status: 'CONFIRMED' } });

      const republished = await publishPreparedSnapshots({
        store,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN
      });
      expect(republished.allConfirmed).toBe(true);
      expect(republished.results.characters).toMatchObject({ reusedIntent: true });
      expect(syncServer.counts.post).toEqual({ characters: 1, weapons: 1, summons: 1 });
    } finally {
      syncServer.server.stop(true);
    }
  });

  test('resume reuses the publication ID, retries only unresolved registries, and recovers lost responses without refetching', async () => {
    const { store } = tempStore();
    const { db } = createD1BatchTestDb();
    const syncServer = await createSyncServer({ db, token: TOKEN });
    syncServer.modes.commitThenFail.add('weapons');
    try {
      await seedSnapshots(store);
      const first = await publishPreparedSnapshots({ store, targetOrigin: syncServer.origin, bearerToken: TOKEN });
      expect(first.allConfirmed).toBe(false);
      expect(first.results.characters).toMatchObject({ status: 'COMMITTED' });
      expect(first.results.summons).toMatchObject({ status: 'COMMITTED' });
      expect(first.results.weapons).toMatchObject({ outcome: 'UNKNOWN' });
      // The server committed the first attempt but all response attempts were
      // lost; retries reused one publication ID and one expected revision.
      expect(syncServer.publications.filter((entry) => entry.type === 'weapons')).toHaveLength(3);
      expect(new Set(syncServer.publications.filter((entry) => entry.type === 'weapons').map((entry) => entry.publicationId)).size).toBe(1);
      expect(store.readIntent('weapons')).toMatchObject({ status: 'UNKNOWN', outcome: 'UNKNOWN', expectedRevision: 0 });
      const serverStatusBeforeResume = await getRegistrySyncStatus(asAppDb(db), 'weapons');
      expect(serverStatusBeforeResume.revision).toBe(1);
      expect(await db.select().from((await import('../app/db/schema')).registrySyncReceipts)).toHaveLength(3);

      syncServer.modes.commitThenFail.delete('weapons');
      const countsBeforeResume = {
        get: { ...syncServer.counts.get },
        post: { ...syncServer.counts.post }
      };
      const originalFetch = globalThis.fetch;
      const urls: string[] = [];
      globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        urls.push(String(input));
        return originalFetch(input, init);
      }) as typeof fetch;
      let resumed;
      try {
        resumed = await resumePublishing({ store, bearerToken: TOKEN, environment: { MIKHAGBF_SYNC_STAGING_URL: syncServer.origin } });
      } finally {
        globalThis.fetch = originalFetch;
      }
      expect(resumed.allResolved).toBe(true);
      expect(resumed.results.weapons).toMatchObject({ status: 'ALREADY_COMMITTED', resumed: true });
      expect(resumed.results.characters).toMatchObject({ resumed: false });
      expect(resumed.results.summons).toMatchObject({ resumed: false });
      expect(syncServer.counts.get).toEqual(countsBeforeResume.get);
      expect(syncServer.counts.post.weapons).toBe(countsBeforeResume.post.weapons + 1);
      expect(syncServer.counts.post.characters).toBe(countsBeforeResume.post.characters);
      expect(syncServer.counts.post.summons).toBe(countsBeforeResume.post.summons);
      expect(urls.some((url) => url.includes('gbf.wiki'))).toBe(false);
      expect(store.readIntent('weapons')).toMatchObject({ status: 'CONFIRMED', outcome: 'ALREADY_COMMITTED', confirmedRevision: 1 });
      expect((await getRegistrySyncStatus(asAppDb(db), 'weapons')).revision).toBe(1);
      expect(syncServer.publications.filter((entry) => entry.type === 'weapons').every((entry, _, all) => entry.publicationId === all[0].publicationId)).toBe(true);
    } finally {
      syncServer.server.stop(true);
    }
  });

  test('conflicts are persisted and never auto-rebased, and unresolved intents block newer snapshots', async () => {
    const { store } = tempStore();
    const { db } = createD1BatchTestDb();
    const syncServer = await createSyncServer({ db, token: TOKEN });
    try {
      await seedSnapshots(store);
      const snapshot = (await store.readLatestSnapshot('weapons'))!;
      const targetOrigin = syncServer.origin;
      const publication: RegistryPublication = {
        id: createPublicationId({
          registry: 'weapons',
          schemaVersion: snapshot.schemaVersion,
          contentChecksum: snapshot.contentChecksum,
          targetOrigin,
          expectedRevision: 0
        }),
        registry: 'weapons' as const,
        schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
        contentChecksum: snapshot.contentChecksum,
        recordCount: snapshot.recordCount,
        expectedRevision: 0,
        targetOrigin
      };
      const serverRows = [
        { title: { name: 'Newer Server Weapon', element: 'Water', type: 'Staff', series: 'Omega' } }
      ];
      const serverContentChecksum = await computeRegistryContentChecksum('weapons', normalizedFixture('weapons', serverRows));
      const serverPublication: RegistryPublication = {
        ...publication,
        id: createPublicationId({
          registry: 'weapons',
          schemaVersion: publication.schemaVersion,
          contentChecksum: serverContentChecksum,
          targetOrigin,
          expectedRevision: 0
        }),
        contentChecksum: serverContentChecksum,
        recordCount: 1
      };
      expect((await publishRegistrySnapshot(asAppDb(db), 'weapons', serverPublication, serverRows as RegistryImportRow[], targetOrigin)).status).toBe('COMMITTED');
      const intent: PublicationIntent = {
        schemaVersion: 1,
        registry: 'weapons',
        publicationId: publication.id,
        targetOrigin,
        snapshotFile: snapshot.file!,
        snapshotChecksum: snapshot.contentChecksum,
        recordCount: snapshot.recordCount,
        expectedRevision: 0,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      store.writeIntent(intent);

      const environment = { MIKHAGBF_SYNC_STAGING_URL: syncServer.origin };
      const conflict = await resumePublishing({ store, bearerToken: TOKEN, types: ['weapons'], environment });
      expect(conflict.allResolved).toBe(false);
      expect(conflict.results.weapons).toMatchObject({
        status: 'CONFLICT',
        outcome: 'CONFLICT',
        expectedRevision: 0,
        currentRevision: 1
      });
      expect(store.readIntent('weapons')).toMatchObject({
        status: 'CONFLICT',
        outcome: 'CONFLICT',
        expectedRevision: 0,
        currentRevision: 1
      });
      const serverAfterConflict = await getRegistrySyncStatus(asAppDb(db), 'weapons');
      expect(serverAfterConflict.revision).toBe(1);
      expect(serverAfterConflict.publicationId).toBe(serverPublication.id);
      const postsAfterConflict = syncServer.counts.post.weapons ?? 0;

      const again = await resumePublishing({ store, bearerToken: TOKEN, types: ['weapons'], environment });
      expect(again.allResolved).toBe(false);
      expect(again.results.weapons).toMatchObject({ status: 'CONFLICT', resumed: false });
      expect(syncServer.counts.post.weapons ?? 0).toBe(postsAfterConflict);

      const unresolved: PublicationIntent = {
        ...intent,
        publicationId: 'pub_unresolved00000000000000000',
        snapshotChecksum: 'b'.repeat(64),
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        expectedRevision: 1
      };
      store.writeIntent(unresolved);
      const blocked = await publishPreparedSnapshots({
        store,
        targetOrigin,
        bearerToken: TOKEN,
        types: ['weapons']
      });
      expect(blocked.allConfirmed).toBe(false);
      expect(blocked.results.weapons).toMatchObject({ status: 'UNKNOWN', reason: 'unresolved_intent' });
      expect(syncServer.counts.post.weapons ?? 0).toBe(postsAfterConflict);
    } finally {
      syncServer.server.stop(true);
    }
  });

  test('rejects cross-origin redirects without forwarding credentials and keeps status local when unauthenticated', async () => {
    const { store } = tempStore();
    const { db } = createD1BatchTestDb();
    await store.writeSnapshot('weapons', normalizedFixture('weapons'));
    let captureRequests = 0;
    let captureAuthorization: string | null = null;
    const capture = Bun.serve({
      port: 0,
      fetch(request) {
        captureRequests++;
        captureAuthorization = request.headers.get('authorization');
        return jsonResponse({ success: true });
      }
    });
    const syncServer = await createSyncServer({ db, token: TOKEN });
    syncServer.modes.redirectPostTo = `http://127.0.0.1:${capture.port}/capture`;
    try {
      const published = await publishPreparedSnapshots({
        store,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN,
        types: ['weapons']
      });
      expect(published.allConfirmed).toBe(false);
      expect(published.results.weapons).toMatchObject({
        outcome: 'INVALID',
        reason: 'redirect_rejected'
      });
      expect(captureRequests).toBe(0);
      expect(captureAuthorization).toBeNull();
      expect(store.readIntent('weapons')).toMatchObject({ status: 'FAILED', outcome: 'INVALID', reason: 'redirect_rejected' });

      const localStatus = await previewSnapshots({ store });
      expect(localStatus.intents).toMatchObject({ weapons: { status: 'FAILED' } });

      syncServer.modes.redirectPostTo = null;
      syncServer.modes.redirectGetTo = `http://127.0.0.1:${capture.port}/capture`;
      const { store: statusStore } = tempStore();
      await seedSnapshots(statusStore);
      const statusBlocked = await publishPreparedSnapshots({
        store: statusStore,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN,
        types: ['weapons']
      });
      expect(statusBlocked.allConfirmed).toBe(false);
      expect(statusBlocked.results.weapons).toMatchObject({ outcome: 'UNKNOWN', reason: 'redirect_rejected' });
      expect(statusStore.readIntent('weapons')).toBeNull();
      expect(captureRequests).toBe(0);
      expect(captureAuthorization).toBeNull();
    } finally {
      syncServer.server.stop(true);
      capture.stop(true);
    }
  });

  test('fresh publish after an admin registry mutation fetches the new revision and succeeds', async () => {
    const { store } = tempStore();
    const { db } = createD1BatchTestDb();
    const syncServer = await createSyncServer({ db, token: TOKEN });
    try {
      await seedSnapshots(store);
      const first = await publishPreparedSnapshots({
        store,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN,
        types: ['weapons']
      });
      expect(first.allConfirmed).toBe(true);
      await createWeapon(asAppDb(db), { name: 'Admin Added Weapon', element: 'Earth', type: 'Axe', series: 'Omega' });
      const nextRows = [{ title: { name: 'Ixaba', element: 'Water', type: 'Katana', series: 'Primal' } }];
      await store.writeSnapshot('weapons', normalizedFixture('weapons', nextRows));
      const next = await publishPreparedSnapshots({
        store,
        targetOrigin: syncServer.origin,
        bearerToken: TOKEN,
        types: ['weapons']
      });
      expect(next.allConfirmed).toBe(true);
      expect(next.results.weapons).toMatchObject({ status: 'COMMITTED', expectedRevision: 2, revision: 3 });
      expect((await getRegistrySyncStatus(asAppDb(db), 'weapons')).revision).toBe(3);
    } finally {
      syncServer.server.stop(true);
    }
  });
});
