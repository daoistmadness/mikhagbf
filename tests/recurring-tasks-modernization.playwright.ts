import { expect, test, type Page } from './fixtures';
import { absoluteE2EUrl } from './e2e-url';

type RecurringTask = {
  id: number;
  title: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  period_key: string;
  is_enabled: boolean;
  status: { is_completed: boolean };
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

async function getDailyTasks(page: Page) {
  const response = await page.request.get(absoluteE2EUrl('/api/recurring-tasks?frequency=daily&include_disabled=true', page));
  expect(response.status()).toBe(200);
  return (await response.json() as { data: RecurringTask[] }).data;
}

async function setCompletion(page: Page, task: RecurringTask, completed: boolean) {
  const action = completed ? 'complete' : 'uncomplete';
  const response = await page.request.post(absoluteE2EUrl(`/api/recurring-tasks/${task.id}/${action}`, page), { data: { period_key: task.period_key } });
  expect(response.status(), `${action} fixture request`).toBe(200);
}

test.describe('recurring task modernization', () => {
  test('completion state updates after the response and persists across reloads', async ({ page }) => {
    await loginAsDemoUser(page);
    const task = (await getDailyTasks(page)).find((candidate) => candidate.is_enabled);
    expect(task, 'an enabled daily recurring task fixture').toBeTruthy();
    const fixture = task!;

    try {
      await setCompletion(page, fixture, false);
      await page.goto('/recurring-tasks', { waitUntil: 'domcontentloaded' });

      const article = page.locator('article').filter({ hasText: fixture.title }).first();
      await expect(article).toBeVisible();
      const completionButton = article.getByRole('button', { name: 'Mark done', exact: true });
      await expect(completionButton).toHaveAttribute('aria-pressed', 'false');

      const completeResponse = page.waitForResponse((response) => response.url().includes(`/api/recurring-tasks/${fixture.id}/complete`) && response.request().method() === 'POST');
      await completionButton.click();
      expect((await completeResponse).status()).toBe(200);
      await expect(article.getByRole('button', { name: 'Done', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('status')).toContainText('Task marked done.');

      await page.reload({ waitUntil: 'domcontentloaded' });
      const reloadedArticle = page.locator('article').filter({ hasText: fixture.title }).first();
      await expect(reloadedArticle.getByRole('button', { name: 'Done', exact: true })).toHaveAttribute('aria-pressed', 'true');

      const uncompleteResponse = page.waitForResponse((response) => response.url().includes(`/api/recurring-tasks/${fixture.id}/uncomplete`) && response.request().method() === 'POST');
      await reloadedArticle.getByRole('button', { name: 'Done', exact: true }).click();
      expect((await uncompleteResponse).status()).toBe(200);
      await expect(reloadedArticle.getByRole('button', { name: 'Mark done', exact: true })).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByRole('status')).toContainText('Task marked pending.');

      await page.reload({ waitUntil: 'domcontentloaded' });
      const finalArticle = page.locator('article').filter({ hasText: fixture.title }).first();
      await expect(finalArticle.getByRole('button', { name: 'Mark done', exact: true })).toHaveAttribute('aria-pressed', 'false');
    } finally {
      await setCompletion(page, fixture, fixture.status.is_completed);
    }
  });
});
