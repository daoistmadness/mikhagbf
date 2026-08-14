import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl } from './e2e-url';

type CharacterRow = {
  id: number;
  name: string;
  isOwned: boolean;
  notes: string;
  level: number;
  awakeningType: string;
  awakeningLevel: number;
  empNotes: string;
  ringEarringNotes: string;
  roleTags: string;
  isFavorite: boolean;
};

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

async function getCharacter(page: Page) {
  const response = await page.request.get(absoluteE2EUrl('/api/characters?full=true', page));
  expect(response.status()).toBe(200);
  return (await response.json() as { data: CharacterRow[] }).data[0];
}

async function restoreCharacter(page: Page, character: CharacterRow) {
  const response = await page.request.put(absoluteE2EUrl('/api/characters', page), {
    data: {
      id: character.id,
      is_owned: character.isOwned,
      notes: character.notes,
      level: character.level,
      awakening_type: character.awakeningType,
      awakening_level: character.awakeningLevel,
      emp_notes: character.empNotes,
      ring_earring_notes: character.ringEarringNotes,
      role_tags: character.roleTags,
      is_favorite: character.isFavorite
    }
  });
  expect(response.status(), 'character fixture cleanup').toBe(200);
}

test.describe('character ownership modernization', () => {
  test('validates and persists the complete scoped ownership editor', async ({ page }) => {
    await loginAsDemoUser(page);
    const fixture = await getCharacter(page);
    expect(fixture, 'a character registry fixture').toBeTruthy();

    try {
      await page.goto('/roster/characters', { waitUntil: 'domcontentloaded' });
      await page.getByLabel('Search characters').fill(fixture.name);
      const row = page.locator('tbody tr').filter({ hasText: fixture.name }).first();
      await expect(row).toBeVisible();
      await row.getByRole('button', { name: 'Edit', exact: true }).click();

      const dialog = page.getByRole('dialog');
      const prefix = `character-${fixture.id}`;
      await expect(dialog.getByRole('heading', { name: `Edit ${fixture.name}`, exact: true })).toBeVisible();
      const level = dialog.locator(`#${prefix}-level`);
      await level.fill('-1');
      await expect(dialog.getByText('Level must be a whole number of at least 0.', { exact: true })).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled();

      await level.fill('110');
      await dialog.locator(`#${prefix}-awakening-level`).fill('2');
      await dialog.locator(`#${prefix}-awakening-type`).fill('Perpetuity');
      await dialog.locator(`#${prefix}-role-tags`).fill('attacker, buffer');
      await dialog.locator(`#${prefix}-notes`).fill('Phase 4 character editor check');
      await dialog.locator(`#${prefix}-emp-notes`).fill('EMP route reviewed');
      await dialog.locator(`#${prefix}-ring-earring-notes`).fill('Ring ready');
      const owned = dialog.getByRole('checkbox', { name: 'Owned', exact: true });
      if ((await owned.getAttribute('aria-checked')) !== 'true') await owned.click();
      const favorite = dialog.getByRole('checkbox', { name: 'Favorite', exact: true });
      if ((await favorite.getAttribute('aria-checked')) !== 'true') await favorite.click();

      const saveResponse = page.waitForResponse((response) => response.url().endsWith('/api/characters') && response.request().method() === 'PUT');
      await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
      expect((await saveResponse).status()).toBe(200);
      await expect(dialog).toHaveCount(0);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByLabel('Search characters').fill(fixture.name);
      await page.locator('tbody tr').filter({ hasText: fixture.name }).first().getByRole('button', { name: 'Edit', exact: true }).click();
      const reloadedDialog = page.getByRole('dialog');
      await expect(reloadedDialog.locator(`#${prefix}-level`)).toHaveValue('110');
      await expect(reloadedDialog.locator(`#${prefix}-awakening-level`)).toHaveValue('2');
      await expect(reloadedDialog.locator(`#${prefix}-awakening-type`)).toHaveValue('Perpetuity');
      await expect(reloadedDialog.locator(`#${prefix}-role-tags`)).toHaveValue('attacker, buffer');
      await expect(reloadedDialog.locator(`#${prefix}-notes`)).toHaveValue('Phase 4 character editor check');
      await expect(reloadedDialog.locator(`#${prefix}-emp-notes`)).toHaveValue('EMP route reviewed');
      await expect(reloadedDialog.locator(`#${prefix}-ring-earring-notes`)).toHaveValue('Ring ready');
      await expect(reloadedDialog.getByRole('checkbox', { name: 'Owned', exact: true })).toHaveAttribute('aria-checked', 'true');
      await expect(reloadedDialog.getByRole('checkbox', { name: 'Favorite', exact: true })).toHaveAttribute('aria-checked', 'true');
    } finally {
      if (fixture) await restoreCharacter(page, fixture);
    }
  });
});
