import { expect, test, type Page } from './fixtures';

async function login(page: Page, username: string, password: string) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/);
  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const size = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: document.documentElement.clientWidth
  }));
  expect(size.document, 'document width').toBeLessThanOrEqual(size.viewport + 1);
  expect(size.body, 'body width').toBeLessThanOrEqual(size.viewport + 1);
}

test('mobile account workflows stay reachable at 320, 360, and 390 pixels', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 740 });
  await login(page, 'demo-user', 'spike123');

  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expectNoHorizontalOverflow(page);
    const menu = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
    const charactersLink = page.getByRole('link', { name: 'Characters' });
    await expect(charactersLink).toBeVisible();
    await charactersLink.click();
    await expect(page).toHaveURL(/\/roster\/characters/);

    for (const [path, heading, searchLabel] of [
      ['/roster/characters', 'Character Roster', 'Search characters'],
      ['/roster/weapons', 'Weapons', 'Search weapons'],
      ['/roster/summons', 'Summons', 'Search summons']
    ] as const) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
      const search = page.getByLabel(searchLabel);
      await expect(search).toBeVisible();
      await search.fill('test');
      await expectNoHorizontalOverflow(page);
    }

    const gridResponse = await page.request.post(new URL('/api/grids', page.url()).toString(), {
      data: { name: `Mobile grid ${width}`, element: 'Fire', category: 'Mobile qualification' }
    });
    expect(gridResponse.status()).toBe(201);
    const grid = await gridResponse.json() as { data: { id: number } };
    await page.goto(`/grids/Fire?grid_id=${grid.data.id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Fire Grid Builder/i })).toBeVisible();
    await expect(page.locator('#weapon-mainhand-0')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto('/teams', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'New team' }).click();
    const name = page.getByLabel('Name').first();
    await expect(name).toBeVisible();
    await name.scrollIntoViewIfNeeded();
    await name.fill(`Mobile ${width}`);
    await expectNoHorizontalOverflow(page);

    await page.goto('/backup', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Backup JSON file').setInputFiles({
      name: `mobile-${width}.json`,
      mimeType: 'application/json',
      buffer: Buffer.from('{ invalid')
    });
    await expect(page.getByRole('alert')).toContainText('not valid JSON');
    await expect(page.getByRole('button', { name: 'Execute Destructive Restore' })).toBeDisabled();
    await expectNoHorizontalOverflow(page);

    await page.route('**/api/export/roster?*', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ meta: { schema_version: '2.2.0' }, characters: [] })
    }));
    await page.goto('/export', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Generate AI Prompt' }).click();
    await expect(page.getByLabel('Generated prompt output')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.unroute('**/api/export/roster?*');
  }

  await page.context().clearCookies();
  await login(page, 'e2e-admin', 'e2e-admin-pass');
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: /Sync Tool/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Fetch/i }).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
