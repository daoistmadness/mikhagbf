import { expect, test, type Page } from './fixtures';

async function loginAsAdmin(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill('e2e-admin');
  await page.locator('input[type="password"]').fill('e2e-admin-pass');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/);
  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

test.describe('admin surface operational feedback', () => {
  test('delete failures preserve the guide and expose the server diagnostic', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
    const firstGuideRow = page.locator('[aria-label="Setup guide inventory"] tbody tr').first();
    await page.route('**/api/setups?id=*', async (route) => {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'setup service unavailable' }) });
    });
    page.once('dialog', (dialog) => {
      expect(dialog.message()).toContain('cannot be undone');
      void dialog.accept();
    });
    await page.getByRole('button', { name: 'Delete' }).first().click();

    await expect(page.getByRole('alert')).toContainText('setup service unavailable');
    await expect(firstGuideRow).toBeVisible();
  });

  test('publish failures do not change the inventory state', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
    const publishButton = page.getByRole('button', { name: /Publish|Unpublish/ }).first();
    const before = await publishButton.innerText();
    await page.route('**/api/setups', async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'publish conflict from another admin' }) });
    });
    await publishButton.click();

    await expect(page.getByRole('alert')).toContainText('publish conflict from another admin');
    await expect(publishButton).toBeVisible();
    await expect(publishButton).toHaveText(before);
  });
});
