import { expect, test, type Page } from './fixtures';

const publishedSlug = 'water-nm200-full-auto-2026';
const publishedTitle = 'Water NM200 Full Auto Setup';
const draftSlug = `p1-public-draft-${Date.now()}`;
const draftTitle = 'P1 Public Draft Must Stay Hidden';

async function loginAsFixture(page: Page, username: string, password: string) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/, { timeout: 5_000 });

  const sessionId = (await page.context().cookies()).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: new URL(page.url()).origin }]);
}

test.describe('public Setup Guide route contract', () => {
  test('anonymous index direct SSR and reload show published content', async ({ page }) => {
    const response = await page.goto('/setups', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'GBF Setup Guides' })).toBeVisible();
    await expect(page.getByRole('heading', { name: publishedTitle })).toBeVisible();

    const reloaded = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloaded?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: publishedTitle })).toBeVisible();
  });

  test('anonymous published detail direct SSR and reload render the guide', async ({ page }) => {
    const response = await page.goto(`/setups/${publishedSlug}`, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: publishedTitle })).toBeVisible();

    const reloaded = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(reloaded?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: publishedTitle })).toBeVisible();
  });

  test('public visibility and management boundaries preserve draft privacy', async ({ page }) => {
    await loginAsFixture(page, 'e2e-admin', 'e2e-admin-pass');
    const created = await page.request.post('/api/setups', {
      data: {
        slug: draftSlug,
        title: draftTitle,
        summary: 'Temporary local E2E draft',
        element: 'Fire',
        contentType: 'Test',
        difficulty: 'Test',
        teamType: 'Test',
        published: false,
        sections: [{ title: 'Draft', body: 'Must not render publicly.' }]
      }
    });
    expect(created.status()).toBe(201);
    const createdGuide = await created.json() as { id: number };

    try {
      await page.context().clearCookies();

      const anonymousIndex = await page.goto('/setups', { waitUntil: 'domcontentloaded' });
      expect(anonymousIndex?.status()).toBe(200);
      await expect(page.getByRole('heading', { name: publishedTitle })).toBeVisible();
      await expect(page.getByRole('heading', { name: draftTitle })).toHaveCount(0);

      const planningGuide = await page.goto('/gbf/unite-and-fight-planner', { waitUntil: 'domcontentloaded' });
      expect(planningGuide?.status()).toBe(200);
      await expect(page.getByRole('link', { name: new RegExp(publishedTitle) })).toBeVisible();
      await expect(page.getByText(draftTitle, { exact: true })).toHaveCount(0);

      const anonymousDraft = await page.goto(`/setups/${draftSlug}`, { waitUntil: 'domcontentloaded' });
      expect(anonymousDraft?.status()).toBe(404);
      await expect(page.getByText('Page not found', { exact: true })).toBeVisible();
      await expect(page.getByText(draftTitle, { exact: true })).toHaveCount(0);

      const anonymousMissing = await page.goto('/setups/definitely-not-a-real-guide', { waitUntil: 'domcontentloaded' });
      expect(anonymousMissing?.status()).toBe(404);
      await expect(page.getByText('Page not found', { exact: true })).toBeVisible();

      await page.context().clearCookies();
      const anonymousManagePage = await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
      expect(anonymousManagePage?.status()).toBe(200);
      await expect(page).toHaveURL(/\/\?next=%2Fsetups%2Fmanage$/);
      await expect(page.getByRole('heading', { name: /private roster planner/i })).toBeVisible();

      await loginAsFixture(page, 'demo-user', 'spike123');
      await page.goto('/setups', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: publishedTitle })).toBeVisible();
      await expect(page.getByRole('heading', { name: draftTitle })).toHaveCount(0);
      const regularDraft = await page.goto(`/setups/${draftSlug}`, { waitUntil: 'domcontentloaded' });
      expect(regularDraft?.status()).toBe(404);
      await expect(page.getByText('Page not found', { exact: true })).toBeVisible();

      await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Administrator privileges are required.', { exact: true })).toBeVisible();

      await loginAsFixture(page, 'e2e-admin', 'e2e-admin-pass');
      await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: /Setup Guide Admin Manager/i })).toBeVisible();
      await expect(page.getByText(draftTitle, { exact: true }).first()).toBeVisible();
    } finally {
      await loginAsFixture(page, 'e2e-admin', 'e2e-admin-pass');
      await page.request.delete(`/api/setups?id=${createdGuide.id}`);
    }
  });
});
