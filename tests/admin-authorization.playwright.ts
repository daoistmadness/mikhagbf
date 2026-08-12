import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl } from './e2e-url';

async function loginAsFixture(page: Page, username: string, password: string, expectedRole: 'user' | 'admin') {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test/, { timeout: 5_000 });
  await expect(page.getByText(/Authenticated Session Verified via D1 & HttpOnly Cookie/i)).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText(new RegExp(`Role:\\s*${expectedRole}`, 'i'))).toBeVisible({ timeout: 5_000 });

  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

async function expectForbidden(response: import('@playwright/test').APIResponse, path: string) {
  expect(response.status(), path).toBe(403);
  expect((await response.json()).code, path).toBe('FORBIDDEN');
}

test.describe('admin registry authorization acceptance', () => {
  test('anonymous sync access is denied before registry controls render', async ({ page }) => {
    expect((await page.request.get(absoluteE2EUrl('/api/wiki?title=Alexiel', page))).status()).toBe(401);
    const syncPage = await page.request.get(absoluteE2EUrl('/sync-tool', page), { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308]).toContain(syncPage.status());
    expect(syncPage.headers().location).toMatch(/\/landing\?next=%2Fsync-tool/);
  });

  test('authenticated non-admin users see denial and cannot mutate shared registries', async ({ page }) => {
    await loginAsFixture(page, 'demo-user', 'spike123', 'user');
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/administrator privileges are required for registry synchronization/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Fetch & Stage Preview|Parse & Stage JSON|Confirm & Commit Sync/i })).toHaveCount(0);

    await expectForbidden(await page.request.post(absoluteE2EUrl('/api/characters', page), { data: {} }), '/api/characters');
    await expectForbidden(await page.request.post(absoluteE2EUrl('/api/weapons', page), { data: {} }), '/api/weapons');
    await expectForbidden(await page.request.post(absoluteE2EUrl('/api/summons', page), { data: {} }), '/api/summons');
    await expectForbidden(await page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: {} }), '/api/sync/import/characters');
    await expectForbidden(await page.request.get(absoluteE2EUrl('/api/wiki?title=Alexiel', page)), '/api/wiki');
  });

  test('the disposable e2e admin can render controls and reach every authorized server boundary', async ({ page }) => {
    await loginAsFixture(page, 'e2e-admin', 'e2e-admin-pass', 'admin');
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Sync Tool' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fetch & Stage Preview' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Manual JSON Fallback' })).toBeVisible();

    // Invalid payloads are intentional here: 400 proves the request passed the
    // administrator gate without creating local registry rows or calling Wiki.
    for (const path of ['/api/characters', '/api/weapons', '/api/summons']) {
      const response = await page.request.post(absoluteE2EUrl(path, page), { data: {} });
      expect(response.status(), path).toBe(400);
      expect((await response.json()).code, path).toBe('VALIDATION_ERROR');
    }
    const importResponse = await page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: {} });
    expect(importResponse.status()).toBe(400);
    expect((await importResponse.json()).code).toBe('VALIDATION_ERROR');
  });
});
