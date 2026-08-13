import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl, E2E_BASE_URL } from './e2e-url';

const baseUrl = E2E_BASE_URL;

async function loginAsDemoUser(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test/, { timeout: 5000 });
  await expect(page.getByText(/Authenticated Session Verified via D1 & HttpOnly Cookie/i)).toBeVisible({ timeout: 5000 });

  const sessionId = (await page.context().cookies(baseUrl)).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();

  await page.context().addCookies([
    { name: 'auth_session', value: sessionId!, url: baseUrl }
  ]);
}

async function expectPageHeading(page: Page, path: string, heading: RegExp | string) {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  expect(response?.status(), `${path} should return a successful document`).toBe(200);
  await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
}

async function expectNoMobileOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
}

async function expectAccessibleControls(page: Page) {
  const unlabeled = await page.locator('input, select, textarea, button').evaluateAll((elements) => {
    return elements
      .filter((element) => {
        const input = element as HTMLInputElement;
        return input.type !== 'hidden' && element.getAttribute('aria-hidden') !== 'true' && !element.hasAttribute('disabled');
      })
      .filter((element) => {
        const text = element.textContent?.trim();
        const hasName = element.getAttribute('aria-label') ||
          element.getAttribute('aria-labelledby') ||
          element.getAttribute('title') ||
          text ||
          element.closest('label')?.textContent?.trim();
        if (hasName) return false;

        const id = element.getAttribute('id');
        return !id || !document.querySelector(`label[for="${CSS.escape(id)}"]`);
      })
      .map((element) => `${element.tagName.toLowerCase()}#${element.id}`);
  });

  expect(unlabeled).toEqual([]);
}

test.describe('UI/UX testing roadmap', () => {
  test('Phase 1 — public landing, onboarding, and login surfaces are reachable', async ({ page }) => {
    await expectPageHeading(page, '/landing', /private roster planner for Granblue Fantasy tacticians/i);
    await expectPageHeading(page, '/welcome', /create your workspace/i);
    await expectPageHeading(page, '/login', 'Welcome back');

    await page.getByLabel('Recovery Token (20 digits)').fill('1');
    await page.getByLabel('PIN (4-8 digits)').fill('1');
    await page.getByRole('button', { name: 'Log in' }).click();
    expect(await page.getByLabel('Recovery Token (20 digits)').evaluate((element) => !(element as HTMLInputElement).checkValidity())).toBe(true);
    expect(await page.getByLabel('PIN (4-8 digits)').evaluate((element) => !(element as HTMLInputElement).checkValidity())).toBe(true);
  });

  test('Phase 1 — unauthenticated users cannot open private roster data', async ({ page }) => {
    await page.goto('/roster/characters', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/landing\?next=%2Froster%2Fcharacters$/);
    await expect(page.getByRole('heading', { name: /private roster planner/i })).toBeVisible();
    await expect(page.locator('#primary-navigation')).toHaveCount(0);
  });

  test('Phase 2 — sync tool remains administrator-gated', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText(/administrator privileges are required for registry synchronization/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /fetch|import|apply/i })).toHaveCount(0);
  });

  test('Phase 3 — roster pages provide search, element filters, and accessible controls', async ({ page }) => {
    await loginAsDemoUser(page);

    await expectPageHeading(page, '/roster/characters', 'Character Roster');
    await expect(page.getByLabel('Search characters')).toBeVisible();
    await expect(page.getByLabel('Filter characters by element')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sort by Unit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sort by Element' })).toBeVisible();
    await expectAccessibleControls(page);

    await expectPageHeading(page, '/roster/weapons', 'Weapons');
    await expect(page.getByLabel('Search weapons')).toBeVisible();
    await expect(page.getByLabel('Filter weapons by element')).toBeVisible();
    await expectAccessibleControls(page);

    await expectPageHeading(page, '/roster/summons', 'Summons');
    await expect(page.getByLabel('Search summons')).toBeVisible();
    await expect(page.getByLabel('Filter summons by element')).toBeVisible();
    await expectAccessibleControls(page);
  });

  test('Phase 4 — grids and teams expose builder entry points', async ({ page }) => {
    await loginAsDemoUser(page);

    await expectPageHeading(page, '/grids', 'Grids');
    await expectPageHeading(page, '/grids/Fire', /Fire Grid Builder/i);
    await expect(page.getByText(/Weapons|No grid exists yet/i).first()).toBeVisible();
    await expectAccessibleControls(page);
    const clearActions = page.locator('button[aria-label^="Clear "]');
    if (await clearActions.count()) {
      await expect(clearActions.first()).toHaveCSS('min-height', '36px');
    }

    await expectPageHeading(page, '/teams', 'Teams');
    await page.getByRole('button', { name: 'New team' }).click();
    await expect(page.getByRole('heading', { name: 'New team' })).toBeVisible();
  });

  test('Phase 4 — account profile persists scoped progress fields', async ({ page }) => {
    await loginAsDemoUser(page);
    await expectPageHeading(page, '/profile', 'Account Profile & Public Sharing');
    await page.locator('#rank').fill('0');
    await expect(page.getByText(/whole number of at least 1/i)).toBeVisible();
    await page.locator('#rank').fill('180');
    await page.locator('#default-mc-class').fill('Viking');
    await page.locator('#master-level').fill('30');
    await page.locator('#account-notes').fill('Profile persistence smoke check');
    await page.getByRole('button', { name: 'Save Account Settings' }).click();
    await expect(page.getByText(/Profile settings updated successfully/i)).toBeVisible();
    const savedProfile = await page.request.get(absoluteE2EUrl('/api/profile', page));
    expect(savedProfile.status()).toBe(200);
    expect((await savedProfile.json()).rank).toBe(180);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#rank')).toHaveValue('180');
    await expect(page.locator('#default-mc-class')).toHaveValue('Viking');
    await expect(page.locator('#master-level')).toHaveValue('30');
  });

  test('Phase 5 — readiness and recurring-task controls render', async ({ page }) => {
    await loginAsDemoUser(page);

    await expectPageHeading(page, '/readiness', 'Readiness Dashboard');
    await expect(page.getByText(/AI Export (Ready|Needs Setup)/i)).toBeVisible();

    await expectPageHeading(page, '/recurring-tasks', 'Recurring Tasks');
    await expect(page.locator('#unf-honor-goal')).toBeVisible();
    await expect(page.locator('#unf-box-goal')).toBeVisible();
    await expect(page.locator('#unf-tier')).toBeVisible();
    const weekly = page.getByRole('button', { name: /^weekly \d+\/\d+ done$/i });
    await weekly.click();
    await expect(weekly).toHaveAttribute('aria-pressed', 'true');
  });

  test('Phase 6 — prompt modes generate the documented limitation warning', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.route('**/api/export/roster?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ meta: { schema_version: '2.2.0' }, data: {} })
      });
    });

    await expectPageHeading(page, '/export', /Export & AI Prompt Builder/i);
    const detailOptions = page.locator('[role="group"][aria-label="Prompt detail"] button');
    await expect(detailOptions).toHaveCount(4);
    await expect(detailOptions.filter({ has: page.getByText('Full Detail', { exact: true }) })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Fast Names Only' }).click();
    await expect(page.getByRole('button', { name: 'Fast Names Only' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Generate AI Prompt' }).click();
    await expect(page.locator('textarea[readonly]')).toContainText('LIMITATION WARNING');
    await expect(page.getByRole('button', { name: 'Copy Prompt' })).toBeVisible();

    await page.getByRole('button', { name: 'Characters Only' }).click();
    await page.getByRole('button', { name: 'Generate AI Prompt' }).click();
    await expect(page.locator('textarea[readonly]')).toContainText('characters only');
  });

  test.fixme('Phase 6 — changing prompt options should visibly mark generated output stale', async () => {
    // Current UI regenerates on demand but has no stale-output indicator.
  });

  test('Phase 7 — backup restore remains gated behind a valid file and exact confirmation', async ({ page }) => {
    await loginAsDemoUser(page);
    await expectPageHeading(page, '/backup', /Database Backup & Restore/i);
    await expect(page.getByRole('button', { name: /Download Backup JSON/i })).toBeVisible();
    await expect(page.getByLabel('Backup JSON file')).toBeVisible();
    await expect(page.getByRole('button', { name: /Execute Destructive Restore/i })).toHaveCount(0);

    await page.getByLabel('Backup JSON file').setInputFiles({
      name: 'invalid-fixture.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}')
    });
    await expect(page.getByRole('heading', { name: /Danger Zone/i })).toBeVisible();
    const restoreButton = page.getByRole('button', { name: /Execute Destructive Restore/i });
    await expect(restoreButton).toBeDisabled();
    await page.getByLabel('Restore confirmation').fill('RESTORE FULL DATABASE BACKUP');
    await expect(restoreButton).toBeEnabled();
  });

  test('Mobile checkpoint — core surfaces do not cause page-level horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAsDemoUser(page);

    for (const path of ['/roster/characters', '/roster/weapons', '/roster/summons', '/teams', '/export', '/backup']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expectNoMobileOverflow(page);
    }
  });

  test('Tablet checkpoint — high-value controls remain readable and reachable', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 1366 });
    await loginAsDemoUser(page);

    await expectPageHeading(page, '/roster/characters', 'Character Roster');
    await expectNoMobileOverflow(page);
    await expect(page.getByRole('button', { name: 'Sort by Unit' })).toHaveCSS('min-height', '40px');

    await expectPageHeading(page, '/readiness', 'Readiness Dashboard');
    await expectNoMobileOverflow(page);

    await expectPageHeading(page, '/export', /Export & AI Prompt Builder/i);
    await expect(page.getByRole('button', { name: 'Generate AI Prompt' })).toBeVisible();
    await expectNoMobileOverflow(page);
  });

  test('Desktop checkpoint — primary planning surfaces remain composed at wide viewport', async ({ page }) => {
    test.setTimeout(120_000);
    await loginAsDemoUser(page);

    for (const viewport of [
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 }
    ]) {
      await page.setViewportSize(viewport);
      for (const path of ['/roster/characters', '/grids/Fire', '/readiness', '/export']) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expectNoMobileOverflow(page);
      }
    }
  });

  test('Shell theme and mobile navigation use declared, reachable states', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.getByRole('button', { name: 'Toggle color theme' })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Characters' })).toBeVisible();
  });
});
