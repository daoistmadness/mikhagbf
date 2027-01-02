import { expect, test, type Page } from './fixtures';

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

async function mockWikiPreview(page: Page, importResponse: { status: number; body: Record<string, unknown> }) {
  const imports: Array<{ rows?: unknown[]; publication?: { expectedRevision?: number; recordCount?: number; targetOrigin?: string } }> = [];
  await page.route('**/api/characters?*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ name: 'Existing Character', imageFile: 'existing.png', imageUrl: 'https://gbf.wiki/images/existing.png', imageSyncedAt: Date.now() }],
        total: 1,
        limit: 100,
        offset: 0
      })
    });
  });

  const wikiImageResponse = JSON.stringify({ query: { pages: { '-1': { title: 'File:Phase 5 Wiki Fixture.png', missing: '' } } } });
  await page.route('https://gbf.wiki/api.php**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: wikiImageResponse });
  });
  await page.route('**/api/wiki?*', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: wikiImageResponse });
  });
  await page.route('**/api/sync/import/characters', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, revision: 7, target: { origin: 'https://app.example' } }) });
      return;
    }
    imports.push(route.request().postDataJSON() as { rows?: unknown[]; publication?: { expectedRevision?: number; recordCount?: number; targetOrigin?: string } });
    await route.fulfill({ status: importResponse.status, contentType: 'application/json', body: JSON.stringify(importResponse.body) });
  });
  return imports;
}

async function stageManualPreview(page: Page) {
  await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Manual JSON Fallback' }).click();
  await page.getByLabel('Paste Raw Cargo JSON Response').fill(JSON.stringify([
    { title: { name: 'Phase 5 Wiki Fixture', image: 'Phase 5 Wiki Fixture.png' }, element: 'Fire', rarity: 'SSR', series: 'Standard' }
  ]));
  await page.getByRole('button', { name: 'Parse & Stage JSON' }).click();
  await expect(page.getByText('1 Records Staged')).toBeVisible();
  await expect(page.getByText('Image diagnostics', { exact: true })).toBeVisible();
  await expect(page.getByText(/1 existing images preserved/)).toBeVisible();
}

test.describe('Wiki sync operational feedback', () => {
  test('manual fallback links to each canonical query and accepts a Cargo JSON file wrapper', async ({ page }) => {
    await loginAsAdmin(page);
    await mockWikiPreview(page, { status: 200, body: { success: true, processed: 1 } });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (value: string) => { (window as Window & { copiedQuery?: string }).copiedQuery = value; } }
      });
    });
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Manual JSON Fallback' }).click();

    const queryLink = page.getByRole('link', { name: 'Open GBF Wiki Cargo JSON' });
    for (const [type, table] of [['characters', 'characters'], ['weapons', 'weapons'], ['summons', 'summons']] as const) {
      await page.getByLabel('Target Registry').selectOption(type);
      const queryHref = await queryLink.getAttribute('href');
      if (!queryHref) throw new Error('Cargo query link is missing its URL.');
      const query = new URL(queryHref);
      expect(query.searchParams.get('tables')).toBe(table);
      expect(query.searchParams.get('offset')).toBe('0');
      await expect(queryLink).toHaveAttribute('target', '_blank');
    }

    await page.getByLabel('Target Registry').selectOption('characters');
    await page.getByRole('button', { name: 'Copy query link' }).click();
    await expect(page.getByRole('button', { name: 'Query link copied' })).toBeVisible();
    const copiedQuery = await page.evaluate(() => (window as Window & { copiedQuery?: string }).copiedQuery);
    expect(new URL(copiedQuery!).searchParams.get('tables')).toBe('characters');

    const cargoResponse = { cargoquery: [{ title: { id: '3040000001', name: 'Cargo Wrapped Character', element: 'Fire', rarity: 'SSR', series: 'Standard' } }] };
    await page.locator('#sync-manual-file').setInputFiles({ name: 'characters.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(cargoResponse)) });
    await expect(page.getByLabel('Paste Raw Cargo JSON Response')).toHaveValue(JSON.stringify(cargoResponse));
    await page.getByRole('button', { name: 'Parse & Stage JSON' }).click();
    await expect(page.getByText('1 Records Staged')).toBeVisible();
  });

  test('manual pages accumulate at Cargo offsets and reject a repeated page', async ({ page }) => {
    await loginAsAdmin(page);
    await mockWikiPreview(page, { status: 200, body: { success: true, processed: 501 } });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Manual JSON Fallback' }).click();
    const firstPage = Array.from({ length: 500 }, (_, index) => ({ title: { id: String(3040000000 + index), name: `Cargo Page Character ${index}`, element: 'Fire', rarity: 'SSR', series: 'Standard' } }));
    const input = page.getByLabel('Paste Raw Cargo JSON Response');
    await input.fill(JSON.stringify({ cargoquery: firstPage }));
    await page.getByRole('button', { name: 'Parse & Stage JSON' }).click();
    await expect(page.getByText('500 rows staged from 1 Cargo page.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Preview 500 accumulated rows/ })).toHaveCount(0);

    const nextQueryHref = await page.getByRole('link', { name: 'Open GBF Wiki Cargo JSON' }).getAttribute('href');
    if (!nextQueryHref) throw new Error('Next-page Cargo query link is missing its URL.');
    const nextQuery = new URL(nextQueryHref);
    expect(nextQuery.searchParams.get('offset')).toBe('500');
    await input.fill(JSON.stringify({ cargoquery: firstPage }));
    await page.getByRole('button', { name: 'Add Cargo Page' }).click();
    await expect(page.getByRole('alert')).toContainText('This Cargo page was already added');

    await input.fill(JSON.stringify({ cargoquery: [{ title: { id: '3040000500', name: 'Cargo Final Page Character', element: 'Water', rarity: 'SSR', series: 'Standard' } }] }));
    await page.getByRole('button', { name: 'Add Cargo Page' }).click();
    await expect(page.getByText('501 Records Staged')).toBeVisible();
    const widths = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
    expect(widths.content).toBeLessThanOrEqual(widths.viewport);
  });

  test('the manual row limit requires a terminal empty Cargo page before preview', async ({ page }) => {
    await loginAsAdmin(page);
    await mockWikiPreview(page, { status: 200, body: { success: true, processed: 3000 } });
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Manual JSON Fallback' }).click();
    await page.getByLabel('Target Registry').selectOption('weapons');
    const rows = Array.from({ length: 3000 }, (_, index) => ({
      title: {
        id: String(1040000000 + index),
        name: `Limit Weapon ${index}`,
        element: 'Fire',
        rarity: 'SSR',
        series: 'Standard',
        type: 'Sword',
      },
    }));
    const input = page.getByLabel('Paste Raw Cargo JSON Response');
    await input.fill(JSON.stringify(rows));
    await page.getByRole('button', { name: 'Parse & Stage JSON' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'The 3000-row limit is staged' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Confirm & Commit Sync/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Preview 3000 accumulated rows/ })).toHaveCount(0);

    await input.fill(JSON.stringify({ cargoquery: [] }));
    await page.getByRole('button', { name: 'Add Cargo Page' }).click();
    await expect(page.getByText('3000 Records Staged')).toBeVisible();
    await expect(page.getByRole('button', { name: /Confirm & Commit Sync/ })).toBeVisible();
  });

  test('manual sync fits 320, 360, and 390 pixel phone viewports', async ({ page }) => {
    await loginAsAdmin(page);
    await mockWikiPreview(page, { status: 200, body: { success: true, processed: 1 } });
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await stageManualPreview(page);
      await expect(page.getByRole('heading', { name: 'How to sync manually' })).toBeVisible();
      const widths = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth
      }));
      expect(widths.content, `content width at ${width}px`).toBeLessThanOrEqual(widths.viewport);
      await page.getByRole('button', { name: /Confirm & Commit Sync/ }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Sync successfully completed' })).toBeVisible();
    }
  });

  test('failed atomic imports explain that the full snapshot may have committed', async ({ page }) => {
    await loginAsAdmin(page);
    await mockWikiPreview(page, { status: 503, body: { error: 'temporary import failure' } });
    await stageManualPreview(page);

    await page.getByRole('button', { name: /Confirm & Commit Sync \(1 Changes\)/ }).click();
    const error = page.getByRole('alert');
    await expect(error).toContainText('temporary import failure');
    await expect(error).toContainText('whole snapshot may already have committed');
    await expect(page.getByRole('button', { name: /Confirm & Commit Sync \(1 Changes\)/ })).toBeVisible();
  });

  test('successful imports show an explicit completion summary and processed count', async ({ page }) => {
    await loginAsAdmin(page);
    await mockWikiPreview(page, { status: 200, body: { success: true, processed: 1 } });
    await stageManualPreview(page);

    await page.getByRole('button', { name: /Confirm & Commit Sync \(1 Changes\)/ }).click();
    const success = page.getByRole('status').filter({ hasText: 'Sync successfully completed' });
    await expect(success).toContainText('Processed 1 characters in one atomic database batch');
  });

  test('discards a preview when the registry revision changed before commit', async ({ page }) => {
    await loginAsAdmin(page);
    await mockWikiPreview(page, { status: 409, body: { success: false, status: 'CONFLICT', error: 'Registry revision conflict.' } });
    await stageManualPreview(page);

    await page.getByRole('button', { name: /Confirm & Commit Sync \(1 Changes\)/ }).click();
    await expect(page.getByRole('alert')).toContainText('The registry changed after this preview');
    await expect(page.getByRole('button', { name: /Confirm & Commit Sync/ })).toHaveCount(0);
  });

  test('submits a registry larger than the old HTTP chunk size in one request', async ({ page }) => {
    await loginAsAdmin(page);
    const imports = await mockWikiPreview(page, { status: 200, body: { success: true, processed: 251, chunks: 26 } });
    const rows = Array.from({ length: 251 }, (_, index) => ({ title: { name: `Full Snapshot Character ${index}`, element: 'Fire', rarity: 'SSR', series: 'Standard' } }));
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Manual JSON Fallback' }).click();
    await page.getByLabel('Paste Raw Cargo JSON Response').fill(JSON.stringify(rows));
    await page.getByRole('button', { name: 'Parse & Stage JSON' }).click();
    await expect(page.getByText('251 Records Staged')).toBeVisible();
    await page.getByRole('button', { name: /Confirm & Commit Sync \(251 Changes\)/ }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Sync successfully completed' })).toBeVisible();
    expect(imports).toHaveLength(1);
    expect(imports[0].rows).toHaveLength(251);
    expect(imports[0].publication).toMatchObject({ expectedRevision: 7, recordCount: 251, targetOrigin: 'https://app.example' });
  });
});
