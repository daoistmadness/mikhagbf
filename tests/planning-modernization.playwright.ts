import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl, E2E_BASE_URL } from './e2e-url';

type RegistryRow = { id: number; name: string; isHighlanderEligible?: boolean };
type CharacterRow = { id: number; name: string };

async function loginAsDemoUser(page: Page) {
  await page.goto('/login-test', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="text"]').fill('demo-user');
  await page.locator('input[type="password"]').fill('spike123');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/protected-test$/);
  const sessionId = (await page.context().cookies(E2E_BASE_URL)).find((cookie) => cookie.name === 'spike_session')?.value;
  expect(sessionId).toBeTruthy();
  await page.context().addCookies([{ name: 'auth_session', value: sessionId!, url: E2E_BASE_URL }]);
}

async function listData<T>(page: Page, path: string) {
  const response = await page.request.get(absoluteE2EUrl(path, page));
  expect(response.status()).toBe(200);
  return (await response.json() as { data: T[] }).data;
}

async function createGrid(page: Page, name: string) {
  const response = await page.request.post(absoluteE2EUrl('/api/grids', page), { data: { name, element: 'Fire', category: 'Planning modernization' } });
  expect(response.status()).toBe(201);
  return (await response.json() as { data: { id: number } }).data;
}

async function deleteGrid(page: Page, gridId: number) {
  const response = await page.request.delete(absoluteE2EUrl('/api/grids/Fire', page), { data: { id: gridId } });
  expect(response.status(), 'grid cleanup').toBe(200);
}

test.describe('grid and team planning modernization', () => {
  test('grid builder preserves sparse slots, mainhand separation, Highlander checks, and clear persistence', async ({ page }) => {
    await loginAsDemoUser(page);
    const [weapons, summons] = await Promise.all([
      listData<RegistryRow>(page, '/api/weapons?full=true'),
      listData<RegistryRow>(page, '/api/summons?full=true')
    ]);
    const weapon = weapons.find((row) => row.isHighlanderEligible !== false) ?? weapons[0];
    const summon = summons[0];
    expect(weapon).toBeTruthy();
    expect(summon).toBeTruthy();
    const grid = await createGrid(page, `Planning grid ${Date.now()}`);

    try {
      const seedResponse = await page.request.post(absoluteE2EUrl('/api/grids/Fire', page), {
        data: {
          gridId: grid.id,
          weaponSlots: [
            { slotType: 'mainhand', slotIndex: 0, weaponId: weapon!.id },
            { slotType: 'basic', slotIndex: 1, weaponId: weapon!.id },
            { slotType: 'extra', slotIndex: 2, weaponId: weapon!.id }
          ],
          summonSlots: [
            { slotType: 'main', slotIndex: 0, summonId: summon!.id },
            { slotType: 'sub', slotIndex: 2, summonId: summon!.id }
          ]
        }
      });
      expect(seedResponse.status()).toBe(200);

      await page.goto(`/grids/Fire?grid_id=${grid.id}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Mainhand' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Basic 2' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Extra 3' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Sub 3' })).toBeVisible();

      const saveDetails = page.waitForResponse((response) => response.url().includes('/api/grids/Fire') && response.request().method() === 'PATCH');
      await page.locator('#grid-highlander').check();
      await expect(page.getByText('Highlander needs attention.', { exact: false })).toBeVisible();
      await page.getByRole('button', { name: 'Save details' }).click();
      expect((await saveDetails).status()).toBe(200);
      await expect(page.getByText('Grid details saved.', { exact: true })).toBeVisible();

      const clearSlot = page.waitForResponse((response) => response.url().includes('/api/grids/Fire') && response.request().method() === 'POST');
      await page.getByRole('button', { name: 'Clear basic weapon slot 2' }).click();
      expect((await clearSlot).status()).toBe(200);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Basic 2' })).toBeVisible();
      await expect(page.getByText(`${weapon!.name} · 0★ · Trans 0`)).toHaveCount(2);
      await expect(page.getByRole('button', { name: 'Clear basic weapon slot 2' })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Mainhand' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Extra 3' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Sub 3' })).toBeVisible();
    } finally {
      await page.goto('/grids', { waitUntil: 'domcontentloaded' });
      await deleteGrid(page, grid.id);
    }
  });

  test('team editor preserves linked grid and sparse character slots through reload', async ({ page }) => {
    await loginAsDemoUser(page);
    const characters = await listData<CharacterRow>(page, '/api/characters?full=true');
    expect(characters.length).toBeGreaterThanOrEqual(2);
    const grid = await createGrid(page, `Team grid ${Date.now()}`);
    let teamId: number | undefined;

    try {
      const createTeamResponse = await page.request.post(absoluteE2EUrl('/api/teams', page), {
        data: {
          name: `Sparse team ${Date.now()}`,
          element: 'Fire',
          type: 'FA',
          grid_id: grid.id,
          characters: [
            { slotIndex: 1, characterId: characters[0]!.id, isEssential: true, slotRole: 'Standard' },
            { slotIndex: 3, characterId: characters[1]!.id, isEssential: false, slotRole: 'Swap Target' }
          ]
        }
      });
      expect(createTeamResponse.status()).toBe(201);
      teamId = (await createTeamResponse.json() as { data: { id: number } }).data.id;

      await page.goto(`/teams?element=Fire&team_id=${teamId}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Edit team' })).toBeVisible();
      await expect(page.locator('#team-character-1')).toHaveValue(String(characters[0]!.id));
      await expect(page.locator('#team-character-3')).toHaveValue(String(characters[1]!.id));
      await expect(page.locator('#team-grid')).toHaveValue(String(grid.id));
      await expect(page.getByRole('button', { name: 'Fire', exact: true })).toHaveAttribute('aria-pressed', 'true');

      const updatedName = `Sparse team updated ${Date.now()}`;
      await page.locator('#team-name').fill(updatedName);
      const saveTeam = page.waitForResponse((response) => response.url().endsWith('/api/teams') && response.request().method() === 'PUT');
      await page.getByRole('button', { name: 'Save team' }).click();
      expect((await saveTeam).status()).toBe(200);
      await expect(page.getByRole('status')).toContainText('Team saved.');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('#team-name')).toHaveValue(updatedName);
      await expect(page.locator('#team-character-1')).toHaveValue(String(characters[0]!.id));
      await expect(page.locator('#team-character-3')).toHaveValue(String(characters[1]!.id));
      await expect(page.locator('#team-grid')).toHaveValue(String(grid.id));
    } finally {
      if (teamId) {
        const response = await page.request.delete(absoluteE2EUrl('/api/teams', page), { data: { id: teamId } });
        expect(response.status(), 'team cleanup').toBe(200);
      }
      await deleteGrid(page, grid.id);
    }
  });
});
