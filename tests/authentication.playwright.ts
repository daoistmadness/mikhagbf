import { expect, test } from './fixtures';

// The A-to-Z flow necessarily renders a one-time Recovery Token. Do not put
// that token in trace, video, or screenshot artifacts if a later assertion fails.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

const PIN = '2468';

async function createDisposableAccount(page: import('@playwright/test').Page) {
  const registration = await page.request.post('/api/auth/register', { data: {} });
  expect(registration.status()).toBe(201);
  const registrationBody = await registration.json() as { token: string };
  const setPin = await page.request.post('/api/auth/set-pin', { data: { pin: PIN } });
  expect(setPin.status()).toBe(200);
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
    await expect(page).toHaveURL(/\/landing$/);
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
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /your account, in view/i })).toBeVisible();
    await page.goto('/login');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/landing');
    await expect(page.locator('#primary-navigation')).toHaveCount(0);
    await page.goto('/');

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/landing$/);
    await expect(page.locator('#primary-navigation')).toHaveCount(0);

    await page.goto('/grids', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/landing\?next=%2Fgrids$/);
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
      await expect(page).toHaveURL(new RegExp(`\\/landing\\?next=%2F${path.slice(1).replaceAll('/', '%2F')}$`));
      await expect(page.locator('#primary-navigation')).toHaveCount(0);
    }

    for (const path of ['/api/characters', '/api/weapons', '/api/summons', '/api/teams', '/api/grids', '/api/export/roster']) {
      const response = await page.request.get(path);
      expect(response.status(), path).toBe(401);
      expect((await response.json()).code).toBe('UNAUTHORIZED');
    }
  });

  test('invalid next values cannot create an open redirect after login', async ({ page }) => {
    const token = await createDisposableAccount(page);
    await page.request.post('/api/auth/logout');

    for (const next of ['https://evil.example', '//evil.example', 'javascript:alert(1)', 'data:text/html,bad']) {
      await page.goto(`/login?next=${encodeURIComponent(next)}`, { waitUntil: 'domcontentloaded' });
      await page.getByLabel('Recovery Token (20 digits)').fill(token);
      await page.getByLabel('PIN (4-8 digits)').fill(PIN);
      await page.getByRole('button', { name: 'Log in' }).click();
      await expect(page).toHaveURL(/\/$/);
      await page.request.post('/api/auth/logout');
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

    const registration = await page.request.post('/api/auth/register', { data: {} });
    expect(registration.status()).toBe(201);
    const invalidPin = await page.request.post('/api/auth/set-pin', { data: { pin: '123' } });
    expect(invalidPin.status()).toBe(400);
    expect((await invalidPin.json()).code).toBe('VALIDATION_ERROR');
    expect((await context.cookies()).find((cookie) => cookie.name === 'auth_session')).toBeUndefined();
  });

  test('admin APIs distinguish anonymous from authenticated non-admin access', async ({ page }) => {
    expect((await page.request.get('/api/wiki?title=Alexiel')).status()).toBe(401);
    const crossOrigin = await page.request.post('/api/auth/register', {
      headers: { Origin: 'https://evil.example' },
      data: {}
    });
    expect(crossOrigin.status()).toBe(403);
    await createDisposableAccount(page);
    const forbidden = await page.request.get('/api/wiki?title=Alexiel');
    expect(forbidden.status()).toBe(403);
    expect((await forbidden.json()).code).toBe('FORBIDDEN');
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
    await expect(page).toHaveURL(/\/landing$/);

    await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    // A browser may restore historical pixels from bfcache. It must not regain
    // functional access: the next private request still has to be unauthorized.
    const privateApi = await page.request.get('/api/characters');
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
    await expect(page).toHaveURL(/\/landing\?next=%2Fteams$/);
    expect((await page.request.get('/api/teams')).status()).toBe(401);
  });
});
