import { expect, test, type Page } from './fixtures';

async function loginAsDemoUser(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill('demo-user');
  await page.locator('input[type="password"]').fill('spike123');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/);
  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

test.describe('export operational feedback', () => {
  test('successful generation identifies schema, target model, and private output', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.route('**/api/export/roster?*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ meta: { schema_version: '2.2.0' }, summary: { payload_stats: {} }, data: {} }) });
    });
    await page.goto('/export', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('AI Target Model').selectOption('gemini');
    await page.getByRole('button', { name: 'Generate AI Prompt' }).click();

    await expect(page.getByRole('status')).toContainText('schema 2.2.0');
    await expect(page.getByLabel('Generated prompt output')).toContainText('TARGET MODEL');
    await expect(page.getByLabel('Generated prompt output')).toContainText('gemini');
    await expect(page.getByRole('button', { name: 'Copy Prompt' })).toBeVisible();
  });

  test('export failures remain alerts and do not become copyable fake output', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.route('**/api/export/roster?*', async (route) => {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'export service unavailable' }) });
    });
    await page.goto('/export', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Generate AI Prompt' }).click();

    await expect(page.getByRole('alert')).toContainText('export service unavailable');
    await expect(page.getByLabel('Generated prompt output')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Copy Prompt' })).toHaveCount(0);
  });
});
