import { expect, test, type Page } from './fixtures';

async function loginAsFixture(page: Page, username: string, password: string) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test/, { timeout: 5_000 });

  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

const userRoutes = [
  { path: '/roster/weapons', marker: 'Search weapons', endpoint: '/api/weapons' },
  { path: '/roster/summons', marker: 'Search summons', endpoint: '/api/summons' },
  { path: '/teams', marker: 'Teams', endpoint: '/api/teams' },
  { path: '/readiness', marker: 'Readiness Dashboard', endpoint: '/api/readiness' },
  { path: '/recurring-tasks', marker: 'Recurring Tasks', endpoint: '/api/recurring-tasks' }
] as const;

function routeMarker(page: Page, route: (typeof userRoutes)[number]) {
  if (route.path === '/roster/weapons' || route.path === '/roster/summons') {
    return page.getByLabel(route.marker);
  }

  return page.getByRole('heading', { name: route.marker, exact: true });
}

test.describe('P2 authenticated SSR loader modernization', () => {
  for (const route of userRoutes) {
    test(`${route.path} renders through direct SSR and reload without authenticated API self-fetches`, async ({ page }) => {
      await loginAsFixture(page, 'demo-user', 'spike123');

      const requests: string[] = [];
      const onRequest = (request: import('@playwright/test').Request) => requests.push(request.url());
      page.on('request', onRequest);
      const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), `${route.path} direct SSR status`).toBe(200);
      await expect(routeMarker(page, route)).toBeVisible();
      expect(requests.filter((url) => url.includes(route.endpoint))).toEqual([]);

      requests.length = 0;
      const reloaded = await page.reload({ waitUntil: 'domcontentloaded' });
      expect(reloaded?.status(), `${route.path} reload status`).toBe(200);
      await expect(routeMarker(page, route)).toBeVisible();
      expect(requests.filter((url) => url.includes(route.endpoint))).toEqual([]);
      page.off('request', onRequest);
    });
  }

  test('admin sync-tool direct SSR and reload preserve admin controls without Wiki self-fetch', async ({ page }) => {
    await loginAsFixture(page, 'e2e-admin', 'e2e-admin-pass');
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    const response = await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Sync Tool' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fetch & Stage Preview' })).toBeVisible();
    expect(requests.filter((url) => url.includes('/api/wiki'))).toEqual([]);

    requests.length = 0;
    const reloaded = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloaded?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Sync Tool' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fetch & Stage Preview' })).toBeVisible();
    expect(requests.filter((url) => url.includes('/api/wiki'))).toEqual([]);
  });

  test('authenticated non-admin sync-tool SSR retains the access-denied state', async ({ page }) => {
    await loginAsFixture(page, 'demo-user', 'spike123');
    const response = await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByText(/administrator privileges are required for registry synchronization/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Fetch & Stage Preview|Parse & Stage JSON|Confirm & Commit Sync/i })).toHaveCount(0);
  });
});
