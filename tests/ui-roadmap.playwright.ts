import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl, E2E_BASE_URL } from './e2e-url';
import {
  E2E_MIN_REGISTRY_ROWS,
  hasCompleteE2ERegistryFixture,
} from './e2e-registry-fixture';

const baseUrl = E2E_BASE_URL;
const backupTableNames = [
  'weapon_copies', 'summon_copies', 'grids', 'grid_weapons', 'grid_summons', 'teams', 'team_characters',
  'recurring_task_statuses', 'recurring_task_customizations', 'account_profile', 'unite_and_fight',
  'eternals', 'evokers', 'sandbox_zones', 'proud_quests', 'character_ownership'
];

async function loginAsDemoUser(page: Page) {
  await loginAsFixture(page, 'demo-user', 'spike123');
}

async function loginAsFixture(page: Page, username: string, password: string) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill(username);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test/, { timeout: 5000 });
  await expect(page.getByText(/Authenticated Session Verified via D1 & HttpOnly Cookie/i)).toBeVisible({ timeout: 5000 });

  const sessionId = (await page.context().cookies(baseUrl)).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();

  await page.context().addCookies([
    { name: 'auth_session', value: sessionId!, url: baseUrl }
  ]);
}

async function seedLargeRosterFixture(page: Page) {
  const surfaces = [
    { api: '/api/characters?full=true', importPath: '/api/sync/import/characters', name: 'E2E Full Registry Character', payload: (index: number) => ({ name: `E2E Full Registry Character ${index}`, element: index % 2 ? 'Fire' : 'Water', series: 'Standard' }) },
    { api: '/api/weapons?full=true', importPath: '/api/sync/import/weapons', name: 'E2E Full Registry Weapon', payload: (index: number) => ({ name: `E2E Full Registry Weapon ${index}`, element: index % 2 ? 'Fire' : 'Water', type: 'Sword', series: 'Omega' }) },
    { api: '/api/summons?full=true', importPath: '/api/sync/import/summons', name: 'E2E Full Registry Summon', payload: (index: number) => ({ name: `E2E Full Registry Summon ${index}`, element: index % 2 ? 'Fire' : 'Water', series: 'Omega' }) }
  ] as const;

  await loginAsDemoUser(page);
  const existing = await Promise.all(surfaces.map(async (surface) => {
    const response = await page.request.get(absoluteE2EUrl(surface.api, page));
    expect(response.status()).toBe(200);
    return await response.json() as { data: Array<{ name: string }> };
  }));
  if (hasCompleteE2ERegistryFixture(existing.map((body) => body.data.length))) return;

  await page.context().clearCookies();
  await loginAsFixture(page, 'e2e-admin', 'e2e-admin-pass');
  for (const surface of surfaces) {
    const response = await page.request.post(absoluteE2EUrl(surface.importPath, page), {
      data: { rows: Array.from({ length: E2E_MIN_REGISTRY_ROWS }, (_, index) => ({ title: surface.payload(index) })) }
    });
    expect(response.status(), `${surface.importPath} should seed the complete fixture`).toBe(200);
  }
  await page.context().clearCookies();
  await loginAsDemoUser(page);
}

async function seedOwnedPickerFixture(page: Page) {
  await seedLargeRosterFixture(page);
  const [charactersResponse, weaponsResponse, summonsResponse] = await Promise.all([
    page.request.get(absoluteE2EUrl('/api/characters?full=true', page)),
    page.request.get(absoluteE2EUrl('/api/weapons?full=true', page)),
    page.request.get(absoluteE2EUrl('/api/summons?full=true', page))
  ]);
  const characters = await charactersResponse.json() as { data: Array<{ id: number; name: string }> };
  const weapons = await weaponsResponse.json() as { data: Array<{ id: number; name: string; copies: Array<{ id: number }> }> };
  const summons = await summonsResponse.json() as { data: Array<{ id: number; name: string; copies: Array<{ id: number }> }> };
  const character = characters.data[120]!;
  const weapon = weapons.data[120]!;
  const summon = summons.data[120]!;

  const characterOwnership = await page.request.put(absoluteE2EUrl('/api/characters', page), { data: { id: character.id, is_owned: true } });
  expect(characterOwnership.status()).toBe(200);
  const [weaponCopyResponse, summonCopyResponse] = await Promise.all([
    page.request.post(absoluteE2EUrl(`/api/weapons/${weapon.id}/copies`, page), { data: { stars: 5, quantity: 1, transcendence_level: 0 } }),
    page.request.post(absoluteE2EUrl(`/api/summons/${summon.id}/copies`, page), { data: { stars: 5, quantity: 1, transcendence_level: 0 } })
  ]);
  expect(weaponCopyResponse.status()).toBe(200);
  expect(summonCopyResponse.status()).toBe(200);
  const weaponCopy = (await weaponCopyResponse.json() as { data: { id: number } }).data;
  const summonCopy = (await summonCopyResponse.json() as { data: { id: number } }).data;
  expect(weaponCopy?.id).toBeTruthy();
  expect(summonCopy?.id).toBeTruthy();
  return { character, weapon, summon, weaponCopy, summonCopy };
}

async function createFixtureGrid(page: Page, name: string) {
  const response = await page.request.post(absoluteE2EUrl('/api/grids', page), { data: { name, element: 'Fire', category: 'CRUD reliability' } });
  expect(response.status()).toBe(201);
  return (await response.json() as { data: { id: number; name: string; element: string } }).data;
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
    await expect(page).toHaveURL(/\/\?next=%2Froster%2Fcharacters$/);
    await expect(page.getByRole('heading', { name: /private roster planner/i })).toBeVisible();
    await expect(page.locator('#primary-navigation')).toHaveCount(0);
  });

  test('Phase 2 — sync tool and setup management remain administrator-gated across goto and reload', async ({ page }) => {
    // 1. Anonymous access tests
    await page.context().clearCookies();
    await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/\?next=%2Fsetups%2Fmanage$/);
    await expect(page.getByRole('heading', { name: /private roster planner/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /create new guide/i })).toHaveCount(0);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/\?next=%2Fsetups%2Fmanage$/);
    await expect(page.getByRole('heading', { name: /private roster planner/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /create new guide/i })).toHaveCount(0);

    // Public setup routes under anonymous
    await page.goto('/setups', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /setup guides/i })).toBeVisible();
    await page.goto('/setups/water-nm200-full-auto-2026', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /water nm200 full auto/i })).toBeVisible();

    // Draft / missing public detail slugs -> 404
    const draftRes = await page.goto('/setups/draft-guide-does-not-exist-publicly');
    expect(draftRes?.status()).toBe(404);

    // 2. Regular user access tests
    await loginAsDemoUser(page);
    await page.goto('/sync-tool', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/administrator privileges are required for registry synchronization/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /fetch|import|apply/i })).toHaveCount(0);

    await page.goto('/setups/manage', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Administrator privileges are required.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /create new guide/i })).toHaveCount(0);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Administrator privileges are required.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /create new guide/i })).toHaveCount(0);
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

  test('Phase 3 — roster search and filters cover the complete registry before pagination', async ({ page }) => {
    await seedLargeRosterFixture(page);

    const surfaces = [
      { path: '/roster/characters', api: '/api/characters?full=true', search: 'Search characters', filter: 'Filter characters by element', itemLabel: 'characters', heading: 'Character Roster' },
      { path: '/roster/weapons', api: '/api/weapons?full=true', search: 'Search weapons', filter: 'Filter weapons by element', itemLabel: 'weapons', heading: 'Weapons' },
      { path: '/roster/summons', api: '/api/summons?full=true', search: 'Search summons', filter: 'Filter summons by element', itemLabel: 'summons', heading: 'Summons' }
    ] as const;

    for (const surface of surfaces) {
      const startedAt = Date.now();
      const response = await page.request.get(absoluteE2EUrl(surface.api, page));
      expect(response.status(), `${surface.api} should return the complete roster`).toBe(200);
      const payload = await response.body();
      const body = JSON.parse(payload.toString()) as { data: Array<{ id: number; name: string; element: string }>; total: number };
      console.info(`[roster-full-registry] ${surface.itemLabel}: ${body.data.length} rows, ${payload.byteLength} bytes, ${Date.now() - startedAt}ms`);
      expect(body.data.length).toBeGreaterThanOrEqual(E2E_MIN_REGISTRY_ROWS);
      expect(body.total).toBe(body.data.length);

      const target = body.data[120]!;
      const boundedResponse = await page.request.get(absoluteE2EUrl(surface.api.replace('full=true', 'limit=100&offset=0'), page));
      expect(boundedResponse.status()).toBe(200);
      const boundedBody = await boundedResponse.json() as { data: Array<{ id: number }> };
      expect(boundedBody.data.some((row) => row.id === target.id)).toBe(false);
      await expectPageHeading(page, surface.path, surface.heading);
      await expect(page.getByRole('button', { name: `Next ${surface.itemLabel} page` })).toBeEnabled();
      await page.getByRole('button', { name: `Next ${surface.itemLabel} page` }).click();
      await expect(page.getByText(/Page 2 of/i)).toBeVisible();

      const search = page.getByLabel(surface.search);
      await search.fill(target.name);
      await expect(page.getByText(target.name, { exact: true }).last()).toBeVisible();
      await expect(page.getByText(new RegExp(`1 of ${body.total} ${surface.itemLabel}`, 'i')).first()).toBeVisible();

      await search.fill('');
      await page.getByLabel(surface.filter).selectOption(target.element);
      await search.fill(target.name);
      await expect(page.getByText(target.name, { exact: true }).last()).toBeVisible();

      await search.fill('');
      await page.getByLabel(surface.filter).selectOption('All');
      await expect(page.getByText(new RegExp(`${body.total} ${surface.itemLabel}`, 'i')).first()).toBeVisible();
    }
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

  test('Phase 4 — grid routing, reconciliation, and full owned pickers remain reliable', async ({ page }) => {
    test.setTimeout(120_000);
    const fixture = await seedOwnedPickerFixture(page);
    const firstGrid = await createFixtureGrid(page, `CRUD reliability A ${Date.now()}`);
    const secondGrid = await createFixtureGrid(page, `CRUD reliability B ${Date.now()}`);

    await page.goto(`/grids/Fire?grid_id=${firstGrid.id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Fire Grid Builder/i })).toBeVisible();
    const weaponSelect = page.locator('#weapon-mainhand-0');
    const summonSelect = page.locator('#summon-main-0');
    const weaponValue = `${fixture.weapon.id}-${fixture.weaponCopy.id}`;
    const summonValue = `${fixture.summon.id}-${fixture.summonCopy.id}`;
    await expect(weaponSelect.locator(`option[value="${weaponValue}"]`)).toHaveCount(1);
    await expect(summonSelect.locator(`option[value="${summonValue}"]`)).toHaveCount(1);

    let delayedPostSeen = false;
    await page.route('**/api/grids/Fire*', async (route) => {
      if (route.request().method() !== 'POST' || delayedPostSeen) {
        await route.continue();
        return;
      }
      delayedPostSeen = true;
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 750));
      await route.fulfill({ response });
    });
    await weaponSelect.selectOption(weaponValue);
    await expect(summonSelect).toBeDisabled();
    await expect(weaponSelect).toBeEnabled();
    await page.unroute('**/api/grids/Fire*');
    await summonSelect.selectOption(summonValue);
    await expect(summonSelect).toBeEnabled();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(weaponSelect).toHaveValue(weaponValue);
    await expect(summonSelect).toHaveValue(summonValue);

    const selectedGrid = page.locator('section.app-surface select').first();
    await selectedGrid.selectOption(String(secondGrid.id));
    await expect(page).toHaveURL(new RegExp(`[?&]grid_id=${secondGrid.id}(?:&|$)`));
    await expect(page.locator('input').nth(0)).toHaveValue(secondGrid.name);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`[?&]grid_id=${firstGrid.id}(?:&|$)`));
    await expect(page.locator('input').nth(0)).toHaveValue(firstGrid.name);

    await page.route(`**/api/grids/Fire?grid_id=${firstGrid.id}`, async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await weaponSelect.selectOption('');
    await expect(page.getByText('No grid exists yet. Create one from the grids list.')).toHaveCount(0);
    await page.unroute(`**/api/grids/Fire?grid_id=${firstGrid.id}`);
  });

  test('Phase 4 — sparse grid slots render and mutate by canonical slotIndex', async ({ page }) => {
    test.setTimeout(120_000);
    const fixture = await seedOwnedPickerFixture(page);
    const weaponsResponse = await page.request.get(absoluteE2EUrl('/api/weapons?full=true', page));
    expect(weaponsResponse.status()).toBe(200);
    const weapons = await weaponsResponse.json() as { data: Array<{ id: number; name: string }> };
    const replacementWeapon = weapons.data.find((weapon) => weapon.id !== fixture.weapon.id)!;
    expect(replacementWeapon).toBeTruthy();
    const replacementCopyResponse = await page.request.post(absoluteE2EUrl(`/api/weapons/${replacementWeapon.id}/copies`, page), { data: { stars: 4, quantity: 1, transcendence_level: 0 } });
    expect(replacementCopyResponse.status()).toBe(200);
    const replacementCopy = (await replacementCopyResponse.json() as { data: { id: number } }).data;
    const grid = await createFixtureGrid(page, `Sparse slot identity ${Date.now()}`);
    const weaponValue = `${fixture.weapon.id}-${fixture.weaponCopy.id}`;
    const replacementWeaponValue = `${replacementWeapon.id}-${replacementCopy.id}`;
    const summonValue = `${fixture.summon.id}-${fixture.summonCopy.id}`;

    const initialResponse = await page.request.post(absoluteE2EUrl('/api/grids/Fire', page), {
      data: {
        gridId: grid.id,
        weaponSlots: [{ slotType: 'basic', slotIndex: 1, weaponId: fixture.weapon.id, weaponCopyId: fixture.weaponCopy.id, stars: 5, transcendenceLevel: 0 }],
        summonSlots: [{ slotType: 'sub', slotIndex: 1, summonId: fixture.summon.id, summonCopyId: fixture.summonCopy.id, stars: 5, transcendenceLevel: 0 }]
      }
    });
    expect(initialResponse.status()).toBe(200);

    await page.goto(`/grids/Fire?grid_id=${grid.id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Fire Grid Builder/i })).toBeVisible();
    const basicOne = page.locator('#weapon-basic-0');
    const basicTwo = page.locator('#weapon-basic-1');
    const subOne = page.locator('#summon-sub-0');
    const subTwo = page.locator('#summon-sub-1');
    await expect(basicOne).toHaveValue('');
    await expect(basicTwo).toHaveValue(weaponValue);
    await expect(subOne).toHaveValue('');
    await expect(subTwo).toHaveValue(summonValue);

    const replacementRequest = page.waitForRequest((request) => request.url().includes('/api/grids/Fire') && request.method() === 'POST');
    const replacementResponse = page.waitForResponse((response) => response.url().includes('/api/grids/Fire') && response.request().method() === 'POST');
    await basicTwo.selectOption(replacementWeaponValue);
    const replacementPayload = JSON.parse((await replacementRequest).postData()!);
    expect(replacementPayload).toMatchObject({ gridId: grid.id, slotType: 'basic', slotIndex: 1, weaponId: replacementWeapon.id, weaponCopyId: replacementCopy.id, stars: 4, transcendenceLevel: 0 });
    expect(replacementPayload).not.toHaveProperty('weaponSlots');
    expect(replacementPayload).not.toHaveProperty('summonSlots');
    expect((await replacementResponse).status()).toBe(200);
    await expect(basicOne).toHaveValue('');
    await expect(basicTwo).toHaveValue(replacementWeaponValue);

    const persisted = await page.request.get(absoluteE2EUrl(`/api/grids/Fire?grid_id=${grid.id}`, page));
    expect(persisted.status()).toBe(200);
    const persistedBody = await persisted.json() as { data: { weapons: { basic: Array<{ slotIndex: number; weapon?: { id: number } }> }; summons: { sub: Array<{ slotIndex: number }> } } };
    expect(persistedBody.data.weapons.basic).toEqual([expect.objectContaining({ slotIndex: 1, weapon: expect.objectContaining({ id: replacementWeapon.id }) })]);
    expect(persistedBody.data.summons.sub).toEqual([expect.objectContaining({ slotIndex: 1 })]);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(basicOne).toHaveValue('');
    await expect(basicTwo).toHaveValue(replacementWeaponValue);
    await expect(subOne).toHaveValue('');
    await expect(subTwo).toHaveValue(summonValue);

    const clearRequest = page.waitForRequest((request) => request.url().includes('/api/grids/Fire') && request.method() === 'POST');
    const clearResponse = page.waitForResponse((response) => response.url().includes('/api/grids/Fire') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Clear basic weapon slot 2' }).click();
    const clearPayload = JSON.parse((await clearRequest).postData()!);
    expect(clearPayload).toMatchObject({ gridId: grid.id, slotType: 'basic', slotIndex: 1, weaponId: null });
    expect(clearPayload).not.toHaveProperty('weaponSlots');
    expect(clearPayload).not.toHaveProperty('summonSlots');
    expect((await clearResponse).status()).toBe(200);
    await expect(basicOne).toHaveValue('');
    await expect(basicTwo).toHaveValue('');
    const cleared = await page.request.get(absoluteE2EUrl(`/api/grids/Fire?grid_id=${grid.id}`, page));
    expect(cleared.status()).toBe(200);
    const clearedBody = await cleared.json() as { data: { weapons: { basic: unknown[] }; summons: { sub: Array<{ slotIndex: number; summonCopyId: number; summon: { id: number } }> } } };
    expect(clearedBody.data.weapons.basic).toEqual([]);
    expect(clearedBody.data.summons.sub).toEqual([expect.objectContaining({ slotIndex: 1, summonCopyId: fixture.summonCopy.id, summon: expect.objectContaining({ id: fixture.summon.id }) })]);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(basicOne).toHaveValue('');
    await expect(basicTwo).toHaveValue('');
  });

  test('Phase 4 — team deep links and character references beyond the old picker boundary persist', async ({ page }) => {
    test.setTimeout(120_000);
    const fixture = await seedOwnedPickerFixture(page);
    const grid = await createFixtureGrid(page, `Team CRUD reliability ${Date.now()}`);
    const teamName = `Team CRUD reliability ${Date.now()}`;

    await page.goto(`/teams?element=Fire`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'New team' }).click();
    await page.getByLabel('Name').first().fill(teamName);
    await page.getByLabel('Character slot 1', { exact: true }).selectOption(String(fixture.character.id));
    await page.getByLabel('Linked grid').selectOption(String(grid.id));
    await page.getByRole('button', { name: 'Save team' }).click();
    await expect(page.getByText(teamName, { exact: true })).toBeVisible();

    const teamResponse = await page.request.get(absoluteE2EUrl('/api/teams', page));
    expect(teamResponse.status()).toBe(200);
    const savedTeam = (await teamResponse.json() as { data: Array<{ id: number; name: string }> }).data.find((team) => team.name === teamName);
    expect(savedTeam?.id).toBeTruthy();
    await page.goto(`/teams?element=Fire&team_id=${savedTeam!.id}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Edit team' })).toBeVisible();
    await expect(page.getByLabel('Character slot 1', { exact: true })).toHaveValue(String(fixture.character.id));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Edit team' })).toBeVisible();
    await expect(page.getByLabel('Character slot 1', { exact: true })).toHaveValue(String(fixture.character.id));
  });

  test('Phase 4 — grid and team loader failures remain errors instead of false empty accounts', async ({ page }) => {
    await loginAsDemoUser(page);
    const gridsResponse = await page.request.get(absoluteE2EUrl('/api/grids?element=Fire', page));
    expect(gridsResponse.status()).toBe(200);
    const grid = (await gridsResponse.json() as { data: Array<{ id: number }> }).data[0]!;
    await page.goto('/grids', { waitUntil: 'domcontentloaded' });
    await page.route('**/_serverFn/**', async (route) => {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'temporary failure' }) });
    });
    await page.locator(`a[href="/grids/Fire?grid_id=${grid.id}"]`).click();
    await expect(page.getByText('Page unavailable', { exact: true })).toBeVisible();
    await expect(page.getByText('No grid exists yet. Create one from the grids list.')).toHaveCount(0);
    await page.unroute('**/_serverFn/**');

    await page.route('**/_serverFn/**', async (route) => {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'temporary failure' }) });
    });
    await page.goto('/grids', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'Teams', exact: true }).first().click();
    await expect(page.getByText('Page unavailable', { exact: true })).toBeVisible();
    await expect(page.getByText(/No Earth teams yet/i)).toHaveCount(0);
    await page.unroute('**/_serverFn/**');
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

  test('Phase 6 — target content selection and custom context update prompt output', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.route('**/api/export/roster?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ meta: { schema_version: '2.2.0' }, characters: [] })
      });
    });

    await expectPageHeading(page, '/export', /Export & AI Prompt Builder/i);
    await page.getByLabel('Target Content').selectOption('full_auto');
    await page.getByLabel('Custom Target Context (Optional)').fill('NM200 Water FA solo run');

    await page.getByRole('button', { name: 'Generate AI Prompt' }).click();

    const output = page.locator('textarea[readonly]');
    await expect(output).toContainText('Target Type: Full Auto / Sustain');
    await expect(output).toContainText('Custom Context: NM200 Water FA solo run');
    await expect(output).toContainText('ACCOUNT CONSTRAINTS');
    await expect(output).toContainText('1. Ownership');
    await expect(output).toContainText('## 1. Recommendation Summary');
    await expect(output).toContainText('ACCOUNT DATA (EXPORT V2.2.0)');
    await expect(page.getByRole('button', { name: 'Copy Prompt' })).toBeVisible();
  });

  test('Phase 6 — changing prompt options marks generated output stale until reverted or regenerated', async ({ page }) => {
    await loginAsDemoUser(page);
    await page.route('**/api/export/roster?*', (route) => route.fulfill({
      json: { meta: { schema_version: '2.2.0' }, characters: [] }
    }));
    await expectPageHeading(page, '/export', /Export & AI Prompt Builder/i);
    const target = page.getByLabel('Target Content');
    const generate = page.getByRole('button', { name: 'Generate AI Prompt' });
    const notice = page.getByText('Prompt options changed. Generate again before copying or downloading.');
    const copy = page.getByRole('button', { name: 'Copy Prompt' });
    const download = page.getByRole('button', { name: 'Download', exact: true });

    await generate.click();
    await expect(copy).toBeEnabled();
    const original = await target.inputValue();
    await target.selectOption('full_auto');
    await expect(notice).toBeVisible();
    await expect(copy).toBeDisabled();
    await expect(download).toBeDisabled();

    await target.selectOption(original);
    await expect(notice).toHaveCount(0);
    await expect(copy).toBeEnabled();
    await target.selectOption('full_auto');
    await generate.click();
    await expect(page.getByLabel('Generated prompt output')).toHaveValue(/Target Type: Full Auto/);
    await expect(notice).toHaveCount(0);
    await expect(copy).toBeEnabled();
  });


  test('Phase 6 — pending generation and failed refresh preserve prompt provenance', async ({ page }) => {
    await loginAsDemoUser(page);
    let release!: () => void;
    const heldResponse = new Promise<void>((resolve) => { release = resolve; });
    let requests = 0;
    await page.route('**/api/export/roster?*', async (route) => {
      if (++requests === 1) {
        await heldResponse;
        await route.fulfill({ json: { meta: { schema_version: '2.2.0' }, characters: [] } });
      } else {
        await route.fulfill({ status: 503, json: { error: 'Synthetic refresh failure' } });
      }
    });
    await expectPageHeading(page, '/export', /Export & AI Prompt Builder/i);
    const target = page.getByLabel('Target Content');
    const original = await target.inputValue();
    const generate = page.locator('button[aria-busy]');
    const copy = page.getByRole('button', { name: 'Copy Prompt' });
    const download = page.getByRole('button', { name: 'Download', exact: true });
    const output = page.getByLabel('Generated prompt output');

    try {
      await generate.click();
      await expect(generate).toBeDisabled();
      await target.selectOption('full_auto');
    } finally {
      release();
    }
    await expect(copy).toBeDisabled();
    await expect(download).toBeDisabled();
    const previous = await output.inputValue();
    expect(previous).not.toContain('Target Type: Full Auto');

    await generate.click();
    await expect(page.getByRole('alert')).toContainText('Synthetic refresh failure');
    await expect(output).toHaveValue(previous);
    await expect(copy).toBeDisabled();
    await expect(download).toBeDisabled();
    await target.selectOption(original);
    await expect(copy).toBeEnabled();
    await expect(download).toBeEnabled();
    expect(requests).toBe(2);
  });

  test('Phase 6 — failed refresh with unchanged options marks the previous prompt stale', async ({ page }) => {
    await loginAsDemoUser(page);
    let requests = 0;
    await page.route('**/api/export/roster?*', (route) => {
      if (++requests === 1) {
        return route.fulfill({ json: { meta: { schema_version: '2.2.0' }, characters: [] } });
      }
      return route.fulfill({ status: 503, json: { error: 'Synthetic refresh failure' } });
    });
    await expectPageHeading(page, '/export', /Export & AI Prompt Builder/i);
    const generate = page.getByRole('button', { name: 'Generate AI Prompt' });
    const copy = page.getByRole('button', { name: 'Copy Prompt' });
    const download = page.getByRole('button', { name: 'Download', exact: true });
    const output = page.getByLabel('Generated prompt output');

    await generate.click();
    await expect(copy).toBeEnabled();
    const previous = await output.inputValue();
    await generate.click();

    await expect(page.getByRole('alert')).toContainText('Synthetic refresh failure');
    await expect(output).toHaveValue(previous);
    await expect(page.getByRole('status').filter({ hasText: 'last successful prompt' })).toBeVisible();
    await expect(copy).toBeDisabled();
    await expect(download).toBeDisabled();
    expect(requests).toBe(2);
  });

  test('Phase 7 — backup restore remains gated behind a valid file and exact confirmation', async ({ page }) => {
    await loginAsDemoUser(page);
    await expectPageHeading(page, '/backup', /Database Backup & Restore/i);
    await expect(page.getByRole('button', { name: /Download Backup JSON/i })).toBeVisible();
    await expect(page.getByLabel('Backup JSON file')).toBeVisible();
    await expect(page.getByRole('button', { name: /Execute Destructive Restore/i })).toHaveCount(0);

    await page.getByLabel('Backup JSON file').setInputFiles({
      name: 'schema-v9-fixture.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({
        meta: {
          backup_type: 'mikhagbf_user_backup',
          schema_version: 9,
          user_id: 'roadmap-preview-user',
          generated_at: '2026-08-14T00:00:00.000Z',
          source: 'cloudflare-d1',
          table_order: backupTableNames
        },
        tables: Object.fromEntries(backupTableNames.map((name) => [name, []]))
      }))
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
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });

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
