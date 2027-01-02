import { expect, test, type Page } from './fixtures';
import { computeRegistryContentChecksum, computeRegistryPublicationId, normalizeRegistryRows } from '../app/lib/registry-normalization';
import { REGISTRY_SYNC_SCHEMA_VERSION } from '../app/lib/validation/wiki-sync';
import { absoluteE2EUrl } from './e2e-url';

async function loginAsAdmin(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill('e2e-admin');
  await page.locator('input[type="password"]').fill('e2e-admin-pass');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/);
  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

async function publication(rows: Array<{ title: Record<string, string> }>, targetOrigin: string, expectedRevision: number) {
  const records = normalizeRegistryRows('characters', rows, { now: 1 });
  const contentChecksum = await computeRegistryContentChecksum('characters', records);
  return {
    rows,
    publication: {
      id: await computeRegistryPublicationId({
        registry: 'characters',
        schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
        contentChecksum,
        targetOrigin,
        expectedRevision
      }),
      registry: 'characters' as const,
      schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
      contentChecksum,
      recordCount: records.length,
      expectedRevision,
      targetOrigin
    }
  };
}

test('verified registry publication is atomic through the isolated D1 binding', async ({ page }) => {
  await loginAsAdmin(page);
  const health = await page.request.get(absoluteE2EUrl('/api/health', page));
  expect(health.status()).toBe(200);
  const healthBody = await health.json() as { d1_binding_exists: boolean; db_query_succeeds: boolean };
  expect(healthBody.d1_binding_exists).toBe(true);
  expect(healthBody.db_query_succeeds).toBe(true);

  const ownedName = `E2E D1 owned ${crypto.randomUUID()}`;
  const note = 'Preserve this synthetic user note';
  const created = await page.request.post(absoluteE2EUrl('/api/characters', page), {
    data: { name: ownedName, element: 'Fire', version: 'Standard', is_owned: true, level: 87, notes: note }
  });
  expect(created.status()).toBe(201);

  const statusResponse = await page.request.get(absoluteE2EUrl('/api/sync/import/characters', page));
  expect(statusResponse.status()).toBe(200);
  const status = await statusResponse.json() as { success: boolean; revision: number; target: { origin: string } };
  expect(status.success).toBe(true);
  const initialRevision = status.revision;

  const suffix = crypto.randomUUID();
  const first = await publication([{ title: { name: `E2E D1 race A ${suffix}`, element: 'Water', series: 'Standard' } }], status.target.origin, initialRevision);
  const second = await publication([{ title: { name: `E2E D1 race B ${suffix}`, element: 'Earth', series: 'Standard' } }], status.target.origin, initialRevision);
  const requests = await Promise.all([first, second].map((payload) => page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: payload })));
  const responses = await Promise.all(requests.map(async (response) => ({ status: response.status(), body: await response.json() as { status?: string; publicationId?: string } })));
  expect(responses.filter((response) => response.status === 200 && response.body.status === 'COMMITTED')).toHaveLength(1);
  expect(responses.filter((response) => response.status === 409 && response.body.status === 'CONFLICT')).toHaveLength(1);
  const winner = responses.find((response) => response.body.status === 'COMMITTED')!;
  const winnerPayload = winner.body.publicationId === first.publication.id ? first : second;
  const loserPayload = winnerPayload === first ? second : first;

  const duplicate = await page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: winnerPayload });
  expect(duplicate.status()).toBe(200);
  expect((await duplicate.json() as { status: string }).status).toBe('ALREADY_COMMITTED');

  const ownershipUpdate = await publication([{ title: { name: ownedName, element: 'Light', series: '4 Saints' } }], status.target.origin, initialRevision + 1);
  const ownershipResult = await page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: ownershipUpdate });
  expect(ownershipResult.status()).toBe(200);
  expect((await ownershipResult.json() as { status: string }).status).toBe('COMMITTED');

  const staleName = `E2E D1 stale ${suffix}`;
  const stale = await publication([{ title: { name: staleName, element: 'Dark', series: 'Standard' } }], status.target.origin, initialRevision + 1);
  const staleResult = await page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: stale });
  expect(staleResult.status()).toBe(409);
  expect((await staleResult.json() as { status: string }).status).toBe('CONFLICT');

  const finalStatusResponse = await page.request.get(absoluteE2EUrl('/api/sync/import/characters', page));
  const finalStatus = await finalStatusResponse.json() as { revision: number; publicationId: string };
  expect(finalStatus.revision).toBe(initialRevision + 2);
  expect(finalStatus.publicationId).toBe(ownershipUpdate.publication.id);

  const roster = await page.request.get(absoluteE2EUrl('/api/characters?full=true', page));
  const rosterBody = await roster.json() as { data: Array<{ name: string; element: string; version: string; isOwned: boolean; level: number; notes: string }> };
  const names = new Set(rosterBody.data.map((row) => row.name));
  const winnerName = winnerPayload.rows[0].title.name;
  const loserName = loserPayload.rows[0].title.name;
  expect(names.has(winnerName)).toBe(true);
  expect(names.has(loserName)).toBe(false);
  expect(names.has(staleName)).toBe(false);
  const owned = rosterBody.data.find((row) => row.name === ownedName);
  expect(owned).toMatchObject({ element: 'Light', version: '4 Saints', isOwned: true, level: 87, notes: note });
});

test('browser sync rejects a preview superseded by a newer D1 publication', async ({ page }) => {
  await loginAsAdmin(page);
  const statusResponse = await page.request.get(absoluteE2EUrl('/api/sync/import/characters', page));
  expect(statusResponse.status()).toBe(200);
  const baseline = await statusResponse.json() as { revision: number; target: { origin: string } };
  const name = `E2E D1 browser CAS ${crypto.randomUUID()}`;

  await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Manual JSON Fallback' }).click();
  await page.getByLabel('Paste Raw Cargo JSON Response').fill(JSON.stringify([
    { title: { name, element: 'Fire', series: 'Standard' } }
  ]));
  await page.getByRole('button', { name: 'Parse & Stage JSON' }).click();
  await expect(page.getByText('1 Records Staged')).toBeVisible();

  const newerRows = [{ title: { name, element: 'Earth', series: 'Standard' } }];
  const newerPublication = await publication(newerRows, baseline.target.origin, baseline.revision);
  const committed = await page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: newerPublication });
  expect(committed.status()).toBe(200);
  expect((await committed.json() as { status: string }).status).toBe('COMMITTED');

  await page.getByRole('button', { name: /Confirm & Commit Sync \(1 Changes\)/ }).click();
  await expect(page.getByRole('alert')).toContainText('The registry changed after this preview');
  await expect(page.getByRole('button', { name: /Confirm & Commit Sync/ })).toHaveCount(0);

  const registry = await page.request.get(absoluteE2EUrl('/api/characters?full=true', page));
  expect(registry.status()).toBe(200);
  const body = await registry.json() as { data: Array<{ name: string; element: string }> };
  expect(body.data.find((row) => row.name === name)?.element).toBe('Earth');
});
