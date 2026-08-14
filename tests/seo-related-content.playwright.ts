import { expect, test } from './fixtures';

const publishedSlug = 'water-nm200-full-auto-2026';
const publishedTitle = 'Water NM200 Full Auto Setup';

test.describe('public Planning Library and Setup relationships', () => {
  test('published Setup detail links to its explicit Planning Library resources', async ({ page }) => {
    const response = await page.goto(`/setups/${publishedSlug}`, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Related planning resources' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Planning guide' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Unite & Fight Prep Planner/ })).toHaveAttribute('href', '/gbf/unite-and-fight-planner');
    await expect(page.getByRole('link', { name: /Weapon Grid Planner/ })).toHaveAttribute('href', '/gbf/weapon-grid-planner');
    await expect(page.getByRole('link', { name: /Team Planner/ })).toHaveAttribute('href', '/gbf/team-planner');
  });

  test('Planning Library detail links back to the published Setup example', async ({ page }) => {
    const response = await page.goto('/gbf/unite-and-fight-planner', { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Related planning resources' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Setup example' })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(publishedTitle) })).toHaveAttribute('href', `/setups/${publishedSlug}`);
  });
});
