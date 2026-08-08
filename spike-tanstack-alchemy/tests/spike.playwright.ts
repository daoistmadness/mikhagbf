import { expect, test } from '@playwright/test';

test.describe('Phase B0 Architectural Proof Suite', () => {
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
});
