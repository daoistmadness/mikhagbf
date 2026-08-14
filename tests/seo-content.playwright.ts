import { expect, test } from './fixtures';

const guideSlugs = [
  'roster-planner',
  'weapon-grid-planner',
  'team-planner',
  'ai-roster-analysis-export',
  'daily-weekly-checklist',
  'unite-and-fight-planner',
  'account-progression-tracker',
  'grid-notes-template',
  'team-notes-template'
];

test.describe('Planning Library content quality', () => {
  for (const slug of guideSlugs) {
    test(`/gbf/${slug} is substantive and server-rendered`, async ({ page }) => {
      const response = await page.goto(`/gbf/${slug}`, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), slug).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
      const content = page.getByRole('main').last();
      expect(await content.locator('section').count()).toBeGreaterThanOrEqual(3 + (slug.endsWith('template') ? 1 : 0));
      await expect(content).toContainText(/private|planning/i);
    });
  }

  for (const slug of ['grid-notes-template', 'team-notes-template']) {
    test(`/gbf/${slug} exposes an accessible copyable template`, async ({ page }) => {
      await page.goto(`/gbf/${slug}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Copyable Markdown template' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Copy Markdown template' })).toBeVisible();
      await expect(page.locator('pre code')).toContainText('Failure conditions');
      await expect(page.getByText(/Purpose/).last()).toBeVisible();
    });
  }
});
