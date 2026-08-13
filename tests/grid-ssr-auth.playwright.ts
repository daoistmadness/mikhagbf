import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl, E2E_BASE_URL } from './e2e-url';

async function loginAsDemoUser(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill('demo-user');
  await page.locator('input[type="password"]').fill('spike123');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test/, { timeout: 5_000 });
  await expect(page.getByText(/Authenticated Session Verified via D1 & HttpOnly Cookie/i)).toBeVisible({ timeout: 5_000 });

  const sessionId = (await page.context().cookies(E2E_BASE_URL)).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: E2E_BASE_URL }]);
}

async function createGrid(page: Page, name: string) {
  const response = await page.request.post(absoluteE2EUrl('/api/grids', page), {
    data: { name, element: 'Fire', category: 'SSR auth regression' }
  });
  expect(response.status()).toBe(201);
  return (await response.json() as { data: { id: number; name: string } }).data;
}

async function expectGrid(page: Page, grid: { id: number; name: string }) {
  await expect(page).toHaveURL(new RegExp(`[?&]grid_id=${grid.id}(?:&|$)`));
  await expect(page.getByRole('heading', { name: /Fire Grid Builder/i })).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(grid.name);
  await expect(page.locator('section.app-surface select').first()).toHaveValue(String(grid.id));
}

test.describe('Grid SSR authentication context', () => {
  test('authenticated direct page.goto loads the canonical grid', async ({ page }) => {
    await loginAsDemoUser(page);
    const grid = await createGrid(page, `SSR direct ${Date.now()}`);

    const response = await page.goto(`/grids/Fire?grid_id=${grid.id}`, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expectGrid(page, grid);
  });

  test('authenticated page.reload preserves the canonical grid', async ({ page }) => {
    await loginAsDemoUser(page);
    const grid = await createGrid(page, `SSR reload ${Date.now()}`);

    await page.goto(`/grids/Fire?grid_id=${grid.id}`, { waitUntil: 'domcontentloaded' });
    await expectGrid(page, grid);
    const response = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expectGrid(page, grid);
  });

  test('a persisted grid mutation is reflected after a hard refresh', async ({ page }) => {
    await loginAsDemoUser(page);
    const grid = await createGrid(page, `SSR mutation ${Date.now()}`);
    const updated = `${grid.name} updated`;

    await page.goto(`/grids/Fire?grid_id=${grid.id}`, { waitUntil: 'domcontentloaded' });
    await expectGrid(page, grid);
    const saveResponse = page.waitForResponse((response) => response.url().includes(`/api/grids/Fire`) && response.request().method() === 'PATCH');
    await page.getByLabel('Name', { exact: true }).fill(updated);
    await page.getByRole('button', { name: 'Save details' }).click();
    expect((await saveResponse).status()).toBe(200);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expectGrid(page, { id: grid.id, name: updated });
  });

  test('client navigation and hard refresh resolve the same selected grid and data', async ({ page }) => {
    await loginAsDemoUser(page);
    const first = await createGrid(page, `SSR navigation A ${Date.now()}`);
    const second = await createGrid(page, `SSR navigation B ${Date.now()}`);

    await page.goto(`/grids/Fire?grid_id=${first.id}`, { waitUntil: 'domcontentloaded' });
    await expectGrid(page, first);
    await page.locator('section.app-surface select').first().selectOption(String(second.id));
    await expectGrid(page, second);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expectGrid(page, second);
  });
});
