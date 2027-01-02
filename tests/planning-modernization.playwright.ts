import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl, E2E_BASE_URL } from './e2e-url';

type RegistryRow = { id: number; name: string; isHighlanderEligible?: boolean };
type InventoryCopy = { id: number; stars: number; quantity: number; transcendenceLevel: number };
type InventoryWeapon = RegistryRow & { copies: InventoryCopy[] };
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
      const clearRequest = page.waitForRequest((request) => request.url().includes('/api/grids/Fire') && request.method() === 'POST');
      await page.getByRole('button', { name: 'Clear basic weapon slot 2' }).click();
      expect((await clearSlot).status()).toBe(200);
      const clearPayload = (await clearRequest).postDataJSON() as Record<string, unknown>;
      expect(clearPayload).toMatchObject({ gridId: grid.id, slotType: 'basic', slotIndex: 1, weaponId: null });
      expect('weaponSlots' in clearPayload).toBe(false);
      expect('summonSlots' in clearPayload).toBe(false);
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

  test('grid slot saves use per-slot requests and preserve concurrent stale-state updates', async ({ page }) => {
    await loginAsDemoUser(page);
    const inventory = await listData<InventoryWeapon>(page, '/api/weapons?full=true');
    const candidates = inventory.flatMap((weapon) => {
      const stars = [5, 4, 3, 2, 1, 0].find((value) => !weapon.copies.some((copy) => copy.stars === value));
      return stars === undefined ? [] : [{ weapon, stars }];
    }).slice(0, 3);
    expect(candidates).toHaveLength(3);
    const copies: Array<{ weaponId: number; stars: number }> = [];
    let gridId: number | undefined;

    try {
      const ownedCopies = [] as Array<{ weapon: InventoryWeapon; copy: InventoryCopy }>;
      for (const [index, candidate] of candidates.entries()) {
        const response = await page.request.post(absoluteE2EUrl(`/api/weapons/${candidate.weapon.id}/copies`, page), {
          data: { stars: candidate.stars, quantity: 1, transcendence_level: 2 - index }
        });
        expect(response.status()).toBe(200);
        const copy = (await response.json() as { data: InventoryCopy }).data;
        copies.push({ weaponId: candidate.weapon.id, stars: candidate.stars });
        ownedCopies.push({ weapon: candidate.weapon, copy });
      }

      const grid = await createGrid(page, `Slot race ${Date.now()}`);
      gridId = grid.id;
      await page.goto(`/grids/Fire?grid_id=${grid.id}`, { waitUntil: 'domcontentloaded' });
      const uiRequest = page.waitForRequest((request) => request.url().includes('/api/grids/Fire') && request.method() === 'POST');
      const uiResponse = page.waitForResponse((response) => response.url().includes('/api/grids/Fire') && response.request().method() === 'POST');
      await page.locator('#weapon-basic-0').selectOption(`${ownedCopies[0]!.weapon.id}-${ownedCopies[0]!.copy.id}`);
      const uiPayload = (await uiRequest).postDataJSON() as Record<string, unknown>;
      expect((await uiResponse).status()).toBe(200);
      expect(uiPayload).toMatchObject({
        gridId: grid.id,
        slotType: 'basic',
        slotIndex: 0,
        weaponId: ownedCopies[0]!.weapon.id,
        weaponCopyId: ownedCopies[0]!.copy.id,
        stars: ownedCopies[0]!.copy.stars,
        transcendenceLevel: ownedCopies[0]!.copy.transcendenceLevel,
        augmentation: null,
        keySkill2: null,
        keySkill3: null
      });
      expect('weaponSlots' in uiPayload).toBe(false);
      expect('summonSlots' in uiPayload).toBe(false);
      await expect(page.getByText('Grid slot saved.', { exact: true })).toBeVisible();

      const skillTwoRequest = page.waitForRequest((request) => request.url().includes('/api/grids/Fire') && request.method() === 'POST');
      const skillTwoResponse = page.waitForResponse((response) => response.url().includes('/api/grids/Fire') && response.request().method() === 'POST');
      await page.locator('#weapon-basic-0-key-skill-2').fill('Slot race skill two');
      await page.getByRole('heading', { name: 'Mainhand' }).click();
      const skillTwoPayload = (await skillTwoRequest).postDataJSON() as Record<string, unknown>;
      expect((await skillTwoResponse).status()).toBe(200);
      expect(skillTwoPayload).toMatchObject({ gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponCopyId: ownedCopies[0]!.copy.id, stars: ownedCopies[0]!.copy.stars, transcendenceLevel: ownedCopies[0]!.copy.transcendenceLevel, keySkill2: 'Slot race skill two', keySkill3: '' });
      await expect(page.getByText('Grid slot saved.', { exact: true })).toBeVisible();

      const skillThreeRequest = page.waitForRequest((request) => request.url().includes('/api/grids/Fire') && request.method() === 'POST');
      const skillThreeResponse = page.waitForResponse((response) => response.url().includes('/api/grids/Fire') && response.request().method() === 'POST');
      await page.locator('#weapon-basic-0-key-skill-3').fill('Slot race skill three');
      await page.getByRole('heading', { name: 'Mainhand' }).click();
      const skillThreePayload = (await skillThreeRequest).postDataJSON() as Record<string, unknown>;
      expect((await skillThreeResponse).status()).toBe(200);
      expect(skillThreePayload).toMatchObject({ gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponCopyId: ownedCopies[0]!.copy.id, stars: ownedCopies[0]!.copy.stars, transcendenceLevel: ownedCopies[0]!.copy.transcendenceLevel, keySkill2: 'Slot race skill two', keySkill3: 'Slot race skill three' });
      await expect(page.getByText('Grid slot saved.', { exact: true })).toBeVisible();

      const staleResponse = await page.request.get(absoluteE2EUrl(`/api/grids/Fire?grid_id=${grid.id}`, page));
      expect(staleResponse.status()).toBe(200);
      const stale = (await staleResponse.json() as { data: { grid: { id: number }; weapons: { basic: Array<{ slotIndex: number; weapon: { id: number } }> } } }).data;
      expect(stale.weapons.basic).toEqual(expect.arrayContaining([expect.objectContaining({ slotIndex: 0, weapon: expect.objectContaining({ id: ownedCopies[0]!.weapon.id }) })]));
      const bodies = ownedCopies.slice(1).map(({ weapon, copy }, index) => ({
        gridId: stale.grid.id,
        slotType: 'basic',
        slotIndex: index + 1,
        weaponId: weapon.id,
        weaponCopyId: copy.id,
        stars: copy.stars,
        transcendenceLevel: copy.transcendenceLevel,
        augmentation: null,
        keySkill2: `race skill ${index + 2}`,
        keySkill3: `race alt skill ${index + 2}`
      }));
      expect(bodies).toHaveLength(2);
      expect(bodies.every((body) => !('weaponSlots' in body) && !('summonSlots' in body))).toBe(true);
      const responses = await Promise.all(bodies.map((body) => page.request.post(absoluteE2EUrl('/api/grids/Fire', page), { data: body })));
      expect(responses.map((response) => response.status())).toEqual([200, 200]);

      const persistedResponse = await page.request.get(absoluteE2EUrl(`/api/grids/Fire?grid_id=${grid.id}`, page));
      expect(persistedResponse.status()).toBe(200);
      const persisted = (await persistedResponse.json() as { data: { weapons: { basic: Array<{ slotIndex: number; weapon: { id: number }; weaponCopyId: number | null; stars: number; transcendenceLevel: number; keySkill2: string | null; keySkill3: string | null }> } } }).data;
      expect(persisted.weapons.basic).toEqual(expect.arrayContaining([
        expect.objectContaining({ slotIndex: 0, weapon: expect.objectContaining({ id: ownedCopies[0]!.weapon.id }), weaponCopyId: ownedCopies[0]!.copy.id, stars: ownedCopies[0]!.copy.stars, transcendenceLevel: ownedCopies[0]!.copy.transcendenceLevel }),
        expect.objectContaining({ slotIndex: 1, weapon: expect.objectContaining({ id: ownedCopies[1]!.weapon.id }), weaponCopyId: ownedCopies[1]!.copy.id, stars: ownedCopies[1]!.copy.stars, transcendenceLevel: ownedCopies[1]!.copy.transcendenceLevel, keySkill2: 'race skill 2', keySkill3: 'race alt skill 2' }),
        expect.objectContaining({ slotIndex: 2, weapon: expect.objectContaining({ id: ownedCopies[2]!.weapon.id }), weaponCopyId: ownedCopies[2]!.copy.id, stars: ownedCopies[2]!.copy.stars, transcendenceLevel: ownedCopies[2]!.copy.transcendenceLevel, keySkill2: 'race skill 3', keySkill3: 'race alt skill 3' })
      ]));
    } finally {
      if (gridId !== undefined) {
        await page.goto('/grids', { waitUntil: 'domcontentloaded' });
        await deleteGrid(page, gridId);
      }
      for (const copy of copies) {
        const response = await page.request.post(absoluteE2EUrl(`/api/weapons/${copy.weaponId}/copies`, page), { data: { stars: copy.stars, quantity: 0 } });
        expect(response.status(), 'weapon copy cleanup').toBe(200);
      }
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
