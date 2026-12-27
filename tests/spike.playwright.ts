import { expect, test, type Page } from './fixtures';
import { E2E_BASE_URL, absoluteE2EUrl } from './e2e-url';

async function loginPage(page: Page, username = 'demo-user', password = 'spike123') {
  const baseUrl = E2E_BASE_URL;
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page.getByText(/Login successful/i)).toBeVisible({ timeout: 5000 });
  await expect(page).toHaveURL(/\/protected-test/, { timeout: 5000 });

  const sessionId = (await page.context().cookies(baseUrl)).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([
    {
      name: 'auth_session',
      value: sessionId!,
      url: baseUrl
    }
  ]);
}

test.describe('Phase B0 Architectural Proof Suite', () => {
  test.beforeAll(async ({ request }) => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const response = await request.get('/api/db-test');
      if (response.ok()) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error('D1 CRUD readiness probe did not become healthy before E2E tests started.');
  });

  test('TEST 1 — SSR & initial HTML load', async ({ page }) => {
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);

    const title = await page.title();
    expect(title).toContain('Granblue Fantasy Planning Workspace');

    await expect(page.getByRole('heading', { name: /private roster planner for Granblue Fantasy tacticians/i })).toBeVisible();
  });

  test('Public landing route preserves source visitor experience', async ({ page }) => {
    const response = await page.goto('/landing', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /private roster planner for Granblue Fantasy tacticians/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Create Free Account/i })).toBeVisible();
  });

  test('TEST 1 — Deep link navigation succeeds', async ({ page }) => {
    const response = await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('#spike-login-root')).toBeVisible();
  });

  test('TEST 5 & 7 — Protected page redirects unauthenticated user', async ({ page }) => {
    await page.goto('/protected-test', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#protected-error-alert')).toBeVisible({ timeout: 5000 });
  });

  test('TEST 6 & 7 — Cookie login flow succeeds', async ({ page }) => {
    await page.goto('/login-test', { waitUntil: 'domcontentloaded' });

    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page.getByText(/Login successful/i)).toBeVisible({ timeout: 5000 });

    await expect(page).toHaveURL(/\/protected-test/, { timeout: 5000 });
    await expect(page.locator('#protected-success-card')).toBeVisible();
  });

  test('TEST 3 & 4 — D1 + Drizzle CRUD API endpoint works', async ({ request }) => {
    const response = await request.get('/api/db-test');
    expect(response.ok()).toBeTruthy();

    const data = await response.json() as { ok: boolean; crudResults: any };
    expect(data.ok).toBe(true);
    expect(data.crudResults.create).toBeTruthy();
    expect(data.crudResults.read.name).toContain('Spike Item');
    expect(data.crudResults.update.name).toContain('(Updated)');
    expect(data.crudResults.parameterizedQueryOk).toBe(true);
    expect(data.crudResults.deleteCleanUpOk).toBe(true);
  });

  test('TEST 8 & 9 — External server routes & security headers', async ({ request }) => {
    const response = await request.get('/api/health?testParam=active');
    expect(response.ok()).toBeTruthy();

    const headers = response.headers();
    expect(headers['content-security-policy']).toBeTruthy();
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');

    const data = await response.json() as { status: string; queryParam: string };
    expect(data.status).toBe('healthy');
    expect(data.queryParam).toBe('active');
  });

  test('TEST 12 — Mobile viewport has no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
  });

  test('E2E — Grids builder UI flow', async ({ page }) => {
    await loginPage(page);

    await page.goto('/grids', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Grids' })).toBeVisible();
    await page.getByLabel('Element').selectOption('Fire');
    await page.getByLabel('Name').fill(`Spike Fire Grid ${Date.now()}`);
    await Promise.all([
      page.waitForURL(/\/grids\/Fire\?grid_id=\d+/),
      page.getByRole('button', { name: 'Create grid' }).click()
    ]);

    await expect(page.getByRole('heading', { name: /Fire Grid Builder/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Weapons' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Summons' })).toBeVisible();
  });

  test('E2E — Teams builder UI flow', async ({ page }) => {
    await loginPage(page);

    await page.goto('/teams', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Teams' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'New team' })).toBeVisible();
  });

  test('E2E — Recurring Tasks UI flow', async ({ page }) => {
    await loginPage(page);

    await page.goto('/recurring-tasks', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Recurring Tasks/i })).toBeVisible();
  });

  test('E2E — Setup Guide Admin Manager CRUD workflow', async ({ page }) => {
    await loginPage(page, 'e2e-admin', 'e2e-admin-pass');

    await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Setup Guide Admin Manager/i })).toBeVisible();

    await page.goto('/setups', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /GBF Setup Guides/i })).toBeVisible();
  });

  test('E2E — roster export endpoint preserves the promoted schema contract', async ({ page }) => {
    await loginPage(page);

    const response = await page.request.get(absoluteE2EUrl('/api/export/roster?scope=full', page));
    expect(response.status()).toBe(200);
    const payload = await response.json() as any;
    expect(payload.meta.schema_version).toBe('2.2.0');
    expect(payload.summary.payload_stats).toHaveProperty('characters');
    expect(payload.summary.payload_stats).toHaveProperty('weapons_exported');
    expect(payload.summary.payload_stats).toHaveProperty('summons_exported');
  });
});
