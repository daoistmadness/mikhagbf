import { expect, test, type Page } from './fixtures';

async function loginAsFixture(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill('e2e-admin');
  await page.locator('input[type="password"]').fill('e2e-admin-pass');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/);
  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

test.describe('public homepage route architecture', () => {
  test('anonymous root is the SSR public homepage', async ({ page }) => {
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: /private roster planner for granblue fantasy tacticians/i })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://gbfroster.mikuy.my.id/');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Granblue Fantasy/);
    await expect(page).toHaveTitle(/Granblue Fantasy Planning Workspace/);
    await expect(page.locator('#primary-navigation')).toHaveCount(0);
  });

  test('authenticated root remains the same public homepage and offers workspace entry', async ({ page }) => {
    await loginAsFixture(page);
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: /private roster planner for granblue fantasy tacticians/i })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://gbfroster.mikuy.my.id/');
    await expect(page.getByRole('link', { name: 'Open workspace' }).first()).toHaveAttribute('href', '/dashboard');
    await expect(page.getByRole('heading', { name: /your account, in view/i })).toHaveCount(0);
  });

  test('legacy landing is one permanent redirect to root', async ({ page }) => {
    const response = await page.request.get('/landing', { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe('/');

    const final = await page.goto('/landing', { waitUntil: 'domcontentloaded' });
    expect(final?.status()).toBe(200);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /private roster planner for granblue fantasy tacticians/i })).toBeVisible();
  });
});
