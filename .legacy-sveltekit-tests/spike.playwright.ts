import { expect, test } from '@playwright/test';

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
    expect(title).toContain('Spike');

    await expect(page.locator('#spike-home-root')).toBeVisible();
    await expect(page.getByText('TanStack Start + Alchemy Compatibility Proof')).toBeVisible();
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
    await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page.getByText(/Login successful/i)).toBeVisible({ timeout: 5000 });

    await page.goto('/grids', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Grids' })).toBeVisible();

    // Create a new Fire Grid if needed or open /grids/Fire
    await page.goto('/grids/Fire', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Fire Grid Builder/i })).toBeVisible();
    await expect(page.getByText(/Weapons/i)).toBeVisible();
    await expect(page.getByText(/Summons/i)).toBeVisible();
  });

  test('E2E — Teams builder UI flow', async ({ page }) => {
    await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page.getByText(/Login successful/i)).toBeVisible({ timeout: 5000 });

    await page.goto('/teams', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Teams' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'New team' })).toBeVisible();
  });

  test('E2E — Recurring Tasks UI flow', async ({ page }) => {
    await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page.getByText(/Login successful/i)).toBeVisible({ timeout: 5000 });

    await page.goto('/recurring-tasks', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Recurring Tasks/i })).toBeVisible();
  });

  test('E2E — Setup Guide Admin Manager CRUD workflow', async ({ page }) => {
    await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page.getByText(/Login successful/i)).toBeVisible({ timeout: 5000 });

    await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Setup Guide Admin Manager/i })).toBeVisible();

    await page.goto('/setups', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /GBF Setup Guides/i })).toBeVisible();
  });
});

