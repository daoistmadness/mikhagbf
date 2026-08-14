import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';

export type { Page } from '@playwright/test';

export async function waitForHydration(page: Page) {
  const terminalRouteError = page.getByRole('heading', { name: /page unavailable|sign in required|page not found|access denied/i });
  const marker = page.locator('html[data-hydrated]');
  if (await marker.count() === 0) return;

  // A route loader can settle into the explicit error document instead of
  // hydrating the app shell. Wait for either terminal state, not just the
  // success marker.
  const hydratedMarker = page.locator('html[data-hydrated="true"]');
  await Promise.race([
    hydratedMarker.waitFor({ state: 'attached', timeout: 15_000 }),
    terminalRouteError.waitFor({ state: 'visible', timeout: 15_000 })
  ]).catch(() => undefined);
  if (await terminalRouteError.count() > 0) return;
  await expect(hydratedMarker).toHaveCount(1, { timeout: 1_000 });

  // Route modules are code-split and can hydrate after the root marker. A
  // submit control is the route-level readiness signal for interactive forms.
  const submitButton = page.locator('form button[type="submit"]').first();
  if (await submitButton.count() > 0) await expect(submitButton).toBeEnabled({ timeout: 15_000 });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const originalGoto = page.goto.bind(page);
    const originalReload = page.reload.bind(page);

    page.goto = async (url, options) => {
      const response = await originalGoto(url, options);
      await waitForHydration(page);
      return response;
    };

    page.reload = async (options) => {
      const response = await originalReload(options);
      await waitForHydration(page);
      return response;
    };

    await use(page);
  }
});

export { expect };
