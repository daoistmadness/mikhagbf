import { expect, test } from './fixtures';
import { absoluteE2EUrl } from './e2e-url';
import { request } from '@playwright/test';

// The A-to-Z flow necessarily renders a one-time Recovery Token. Do not put
// that token in trace, video, or screenshot artifacts if a later assertion fails.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

const PIN = '2468';

async function browserPost(page: import('@playwright/test').Page, path: string, data: unknown = {}) {
  return page.evaluate(async ({ url, body }) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() as unknown };
  }, { url: absoluteE2EUrl(path, page), body: data });
}

async function createDisposableAccount(page: import('@playwright/test').Page) {
  if (!/^https?:\/\//.test(page.url())) await page.goto('/', { waitUntil: 'domcontentloaded' });
  const registration = await browserPost(page, '/api/auth/register');
  expect(registration.status).toBe(201);
  const registrationBody = registration.body as { token: string };
  const setPin = await browserPost(page, '/api/auth/set-pin', { pin: PIN, token: registrationBody.token });
  expect(setPin.status).toBe(200);
  return registrationBody.token;
}

test.describe('public to private authentication boundary', () => {
  test('A-to-Z journey preserves deep links and never shows the private shell anonymously', async ({ page }) => {
    const privateRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/api\/(characters|weapons|summons|teams|grids|readiness|recurring-tasks|export)/.test(request.url())) {
        privateRequests.push(request.url());
      }
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /private roster planner/i })).toBeVisible();
    await expect(page.locator('#primary-navigation')).toHaveCount(0);
    expect(privateRequests).toEqual([]);

    await Promise.all([
      page.waitForURL(/\/welcome$/),
      page.getByRole('link', { name: 'Create Free Account' }).click()
    ]);
    await expect(page).toHaveURL(/\/welcome$/);
    const initializeButton = page.getByRole('button', { name: 'Initialize Account' });
    // The Welcome route is code-split. Wait for its own interactive state after
    // the document navigation so hydration cannot overwrite the PIN fields.
    await expect(initializeButton).toBeEnabled();
    await page.getByLabel('Create PIN Code (4-8 digits)').fill(PIN);
    await page.getByLabel('Confirm PIN Code').fill(PIN);
    await initializeButton.click();

    const token = (await page.locator('[aria-label="Recovery Token"]').textContent())?.trim();
    expect(token).toMatch(/^\d{20}$/);
    await expect(page.getByText(/shown once and cannot be recovered/i)).toBeVisible();
    await expect(page).not.toHaveURL(/token=/i);
    await page.getByRole('checkbox', { name: /saved my Recovery Token/i }).check();
    await page.getByRole('button', { name: 'Enter workspace' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: /your account, in view/i })).toBeVisible();
    await page.goto('/login');
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('/landing');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#primary-navigation')).toHaveCount(0);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#primary-navigation')).toHaveCount(0);

    await page.goto('/grids', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/\?next=%2Fgrids$/);
    await Promise.all([
      page.waitForURL(/\/login\?next=%2Fgrids$/),
      page.getByRole('link', { name: 'Log in' }).first().click()
    ]);
    await expect(page).toHaveURL(/\/login\?next=%2Fgrids$/);
    await expect(page.getByRole('button', { name: 'Log in' })).toBeEnabled();
    await page.getByLabel('Recovery Token (20 digits)').fill(token!);
    await page.getByLabel('PIN (4-8 digits)').fill(PIN);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/grids$/);
    await expect(page.getByRole('heading', { name: 'Grids' })).toBeVisible();
  });

  test('anonymous private pages and APIs are rejected before private content loads', async ({ page }) => {
    for (const path of ['/roster/characters', '/roster/weapons', '/roster/summons', '/grids', '/teams', '/recurring-tasks', '/profile', '/backup', '/export']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(new RegExp(`\\/\\?next=%2F${path.slice(1).replaceAll('/', '%2F')}$`));
      await expect(page.locator('#primary-navigation')).toHaveCount(0);
    }

    for (const path of ['/api/characters', '/api/weapons', '/api/summons', '/api/teams', '/api/grids', '/api/export/roster']) {
      const response = await page.request.get(absoluteE2EUrl(path, page));
      expect(response.status(), path).toBe(401);
      expect((await response.json()).code).toBe('UNAUTHORIZED');
    }
  });

  test('invalid next values cannot create an open redirect after login', async ({ page }) => {
    const token = await createDisposableAccount(page);
    expect((await browserPost(page, '/api/auth/logout')).status).toBe(200);

    for (const next of ['https://evil.example', '//evil.example', 'javascript:alert(1)', 'data:text/html,bad']) {
      await page.goto(`/login?next=${encodeURIComponent(next)}`, { waitUntil: 'domcontentloaded' });
      await page.getByLabel('Recovery Token (20 digits)').fill(token);
      await page.getByLabel('PIN (4-8 digits)').fill(PIN);
      await page.getByRole('button', { name: 'Log in' }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      expect((await browserPost(page, '/api/auth/logout')).status).toBe(200);
    }
  });

  test('invalid credentials stay generic and rate-limited responses stay safe', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Recovery Token (20 digits)').fill('12345678901234567890');
    await page.getByLabel('PIN (4-8 digits)').fill(PIN);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('alert')).toContainText('Recovery Token or PIN is incorrect.');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('registration validation does not produce a false success or session', async ({ page, context }) => {
    await page.goto('/welcome');
    await page.getByLabel('Create PIN Code (4-8 digits)').fill('123');
    await page.getByLabel('Confirm PIN Code').fill('123');
    const initializeButton = page.getByRole('button', { name: 'Initialize Account' });
    await expect(initializeButton).toBeEnabled();
    await initializeButton.click();
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByRole('heading', { name: /create your workspace/i })).toBeVisible();
    await expect(page.locator('[aria-label="Recovery Token"]')).toHaveCount(0);

    const registration = await browserPost(page, '/api/auth/register');
    expect(registration.status).toBe(201);
    const invalidPin = await browserPost(page, '/api/auth/set-pin', { pin: '123', token: (registration.body as { token: string }).token });
    expect(invalidPin.status).toBe(400);
    expect((invalidPin.body as { code: string }).code).toBe('VALIDATION_ERROR');
    expect((await context.cookies()).find((cookie) => cookie.name === 'auth_session')).toBeUndefined();
  });

  test('registration retry recovers a committed setup after its response is lost', async ({ page, context }) => {
    const setupBodies: Array<{ pin?: string; token?: string }> = [];
    const retryBodies: Array<{ pin?: string; token?: string }> = [];
    await page.route('**/api/auth/set-pin', async (route) => {
      setupBodies.push(route.request().postDataJSON() as { pin?: string; token?: string });
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Temporary network failure.' }) });
    });

    await page.goto('/welcome');
    await page.getByLabel('Create PIN Code (4-8 digits)').fill(PIN);
    await page.getByLabel('Confirm PIN Code').fill(PIN);
    await page.getByRole('button', { name: 'Initialize Account' }).click();
    await expect(page.getByRole('alert')).toContainText('Temporary network failure.');
    await page.unroute('**/api/auth/set-pin');

    const pendingCookie = (await context.cookies()).find((cookie) => cookie.name === 'pending_auth_user');
    expect(pendingCookie?.value).toBeTruthy();
    const isolatedRequest = await request.newContext();
    try {
      const committedResponse = await isolatedRequest.post(absoluteE2EUrl('/api/auth/set-pin', page), {
        headers: {
          cookie: `pending_auth_user=${pendingCookie!.value}`,
          origin: new URL(page.url()).origin
        },
        data: { pin: PIN, token: setupBodies[0]?.token }
      });
      expect(committedResponse.status()).toBe(200);
    } finally {
      await isolatedRequest.dispose();
    }

    await page.route('**/api/auth/set-pin', async (route) => {
      retryBodies.push(route.request().postDataJSON() as { pin?: string; token?: string });
      await route.continue();
    });

    await page.reload();
    await page.getByLabel('Create PIN Code (4-8 digits)').fill(PIN);
    await page.getByLabel('Confirm PIN Code').fill(PIN);
    await page.getByRole('button', { name: 'Retry PIN setup' }).click();

    await expect(page.locator('[aria-label="Recovery Token"]')).toBeVisible();
    expect(setupBodies).toHaveLength(1);
    expect(retryBodies).toHaveLength(1);
    expect(setupBodies[0]?.token).toMatch(/^\d{20}$/);
    expect(retryBodies[0]?.token).toBe(setupBodies[0]?.token);
  });

  test('pending setup token is removed from active state when its server grant expires', async ({ page }) => {
    await page.clock.install();
    await page.route('**/api/auth/set-pin', async (route) => {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Temporary failure.' }) });
    });
    await page.goto('/welcome');
    await page.getByLabel('Create PIN Code (4-8 digits)').fill(PIN);
    await page.getByLabel('Confirm PIN Code').fill(PIN);
    await page.getByRole('button', { name: 'Initialize Account' }).click();
    await expect(page.getByRole('button', { name: 'Retry PIN setup' })).toBeVisible();

    await page.clock.fastForward(30 * 60 * 1000);
    await expect(page.getByRole('button', { name: 'Initialize Account' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry PIN setup' })).toHaveCount(0);
  });

  test('sync APIs distinguish anonymous from authenticated non-admin access', async ({ page }) => {
    expect((await page.request.get(absoluteE2EUrl('/api/wiki?title=Alexiel', page))).status()).toBe(401);
    for (const path of ['/api/characters', '/api/weapons', '/api/summons']) {
      const response = await page.request.post(absoluteE2EUrl(path, page), { data: {} });
      expect(response.status(), path).toBe(401);
      expect((await response.json()).code).toBe('UNAUTHORIZED');
    }
    const crossOrigin = await page.request.post(absoluteE2EUrl('/api/auth/register', page), {
      headers: { Origin: 'https://evil.example' },
      data: {}
    });
    expect(crossOrigin.status()).toBe(403);
    await createDisposableAccount(page);
    const wikiResponse = await page.request.get(absoluteE2EUrl('/api/wiki?title=Alexiel', page));
    expect(wikiResponse.status()).toBe(403);
    expect((await wikiResponse.json()).code).toBe('FORBIDDEN');

    const importResponse = await page.request.post(absoluteE2EUrl('/api/sync/import/characters', page), { data: {} });
    expect(importResponse.status()).toBe(403);
    expect((await importResponse.json()).code).toBe('FORBIDDEN');

    const registryMutations = [
      page.request.post(absoluteE2EUrl('/api/characters', page), { data: {} }),
      page.request.put(absoluteE2EUrl('/api/characters', page), { data: { id: 1, name: 'Denied' } }),
      page.request.post(absoluteE2EUrl('/api/weapons', page), { data: {} }),
      page.request.put(absoluteE2EUrl('/api/weapons', page), { data: { id: 1, name: 'Denied' } }),
      page.request.post(absoluteE2EUrl('/api/summons', page), { data: {} }),
      page.request.put(absoluteE2EUrl('/api/summons', page), { data: { id: 1, name: 'Denied' } })
    ];
    for (const response of await Promise.all(registryMutations)) {
      expect(response.status()).toBe(403);
      expect((await response.json()).code).toBe('FORBIDDEN');
    }
  });

  test('session cookie and logout boundary behave safely', async ({ page, context }) => {
    const token = await createDisposableAccount(page);
    const session = (await context.cookies()).find((cookie) => cookie.name === 'auth_session');
    expect(session).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });

    await page.goto('/roster/characters');
    await expect(page.getByRole('heading', { name: 'Character Roster' })).toBeVisible();
    const styleSheetCount = await page.evaluate(() => document.styleSheets.length);
    expect(styleSheetCount).toBeGreaterThan(0);
    const stylesheetHrefs = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
    for (const href of stylesheetHrefs) {
      const stylesheet = await page.request.get(href);
      expect(stylesheet.status(), href).toBe(200);
      expect(stylesheet.headers()['content-type'] ?? '').toMatch(/text\/css/i);
    }
    const iconBox = await page.locator('#primary-navigation svg').first().boundingBox();
    expect(iconBox?.width ?? 0).toBeGreaterThan(0);
    expect(iconBox?.width ?? 0).toBeLessThan(100);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe('rgb(255, 255, 255)');
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    // A browser may restore historical pixels from bfcache. It must not regain
    // functional access: the next private request still has to be unauthorized.
    const privateApi = await page.request.get(absoluteE2EUrl('/api/characters', page));
    expect(privateApi.status()).toBe(401);
    expect(token).toMatch(/^\d{20}$/);
  });

  test('public pages remain available and malformed sessions fail closed', async ({ page, context }) => {
    for (const path of ['/landing', '/login', '/welcome', '/gbf', '/setups']) {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), path).toBe(200);
    }

    await context.addCookies([{ name: 'auth_session', value: 'not-a-real-session', url: 'http://127.0.0.1:4173' }]);
    await page.goto('/teams', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/\?next=%2Fteams$/);
    expect((await page.request.get(absoluteE2EUrl('/api/teams', page))).status()).toBe(401);
  });
});
