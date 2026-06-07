# /advisor Route Positioning Cleanup Specification

## Goal

Decide the final disposition of the legacy `/advisor` route and clean up its files and tests to align with the current product model. The product is positioned around structured exports for external AI analysis, and the primary navigation/dashboard no longer presents an in-app AI advisor.

## Recommendation

**Convert `/advisor` into a thin redirect to `/export`, preserve the route under smoke test coverage to verify the redirect, keep the obsolete templates library file as-is for safety, and apply only tiny stale copy fixes.**

### Rationale & Scope
Following feedback on the preferred scope, we adopt the following plan:
1. **Thin Redirect:** Implement a SvelteKit load redirect on `/advisor` to redirect directly to `/export`. This preserves bookmarks and ensures a seamless transition.
2. **Smoke Test Preservation:** Keep `/advisor` route coverage in the automated tests, but modify the assertion. When visiting `/advisor`, the test will assert that it successfully redirects and loads `/export`.
3. **No Deletion of `src/lib/prompt-templates.ts`:** We will not delete `src/lib/prompt-templates.ts` in this task. Although it is only imported by `/advisor/+page.svelte`, we will keep the file in place to avoid early destructive actions.
4. **Targeted Wording Fixes:** Avoid broad page rewrites. Only apply minimal wording fixes for stale "AI advisor" phrases (e.g., in metadata descriptions) to align with external AI analysis.

---

## Proposed Changes

### 1. Implement `/advisor` Redirect
* Create a SvelteKit load file `src/routes/advisor/+page.ts` (or `+page.server.ts`) that throws a redirect:
  ```typescript
  import { redirect } from '@sveltejs/kit';
  import type { PageLoad } from './$types';

  export const load: PageLoad = () => {
  	throw redirect(307, '/export');
  };
  ```
* Remove the UI component code inside `src/routes/advisor/+page.svelte` by replacing it with a minimal file or removing the visual rendering block (to avoid rendering an unused layout). 
  > [!NOTE]
  > SvelteKit's redirect in the load function will prevent page rendering entirely, but maintaining a minimal template prevents build warnings.

### 2. Update Smoke Tests
* In `tests/smoke.playwright.ts`:
  * Keep `/advisor` in `PRIMARY_ROUTES`, but update its expected landing elements to match the `/export` page (since navigation will automatically follow the redirect):
    ```diff
    	{
    		path: '/advisor',
    -		heading: /External AI prompt builder/i,
    -		stableText: '1. Select Tactical Template'
    +		heading: /Structured roster export/i,
    +		stableText: 'Generate and download JSON'
    	},
    ```
  * In addition, add a dedicated test in `tests/e2e/auth-navigation.playwright.ts` (or similar) to explicitly verify the redirect URL:
    ```typescript
    test('/advisor redirects authenticated users to /export', async ({ page }) => {
    	await page.goto('/advisor');
    	await expect(page).toHaveURL(/\/export$/);
    });
    ```

### 3. Wording Fixes (Stale Wording Only)
* **Metadata/SEO Only:** Update metadata/meta descriptions that explicitly mention "AI advisor analysis" to "external AI analysis" in:
  * `src/routes/export/+page.svelte` (Line 568 description meta tag)
  * `src/routes/landing/+page.svelte` (Lines 96 & 103 description meta tags)
* **Readiness Link Label Only:** Update the link text and label in `src/routes/readiness/+page.svelte` (Line 193 & 198) to read "External AI Export" instead of "AI Advisor Export".

---

## Acceptance Criteria

- Authenticated navigation to `/advisor` redirects the client to `/export` with a SvelteKit `307` or `308` redirect.
- Existing bookmarks to `/advisor` are preserved and successfully redirect to `/export`.
- Automated smoke tests verify the redirect by validating that visiting `/advisor` displays `/export` content.
- `src/lib/prompt-templates.ts` is preserved as-is.
- No database schemas, migrations, APIs, or auth bindings are touched.
- No broad copy changes are made.

---

## Risks & Mitigation

* **Risk:** Redirect loop or redirect failure during hydration.
  * *Mitigation:* Using standard SvelteKit `throw redirect(...)` inside a load function guarantees clean execution on both server and client side.

---

## Rollback Notes

* Delete `src/routes/advisor/+page.ts`.
* Restore `src/routes/advisor/+page.svelte` content.
* Revert the `tests/smoke.playwright.ts` assertions back to the original `/advisor` page elements.
* Revert the tiny metadata wording changes.

---

## Affected Files

### [NEW]
* [src/routes/advisor/+page.ts](file://wsl.localhost/Ubuntu/home/mikhailryu/projects/mikhagbf/src/routes/advisor/+page.ts) — SvelteKit load redirect.

### [MODIFY]
* [src/routes/advisor/+page.svelte](file://wsl.localhost/Ubuntu/home/mikhailryu/projects/mikhagbf/src/routes/advisor/+page.svelte) — Empty/minimal component content.
* [src/routes/export/+page.svelte](file://wsl.localhost/Ubuntu/home/mikhailryu/projects/mikhagbf/src/routes/export/+page.svelte) — Meta tag wording update.
* [src/routes/readiness/+page.svelte](file://wsl.localhost/Ubuntu/home/mikhailryu/projects/mikhagbf/src/routes/readiness/+page.svelte) — Link text update.
* [src/routes/landing/+page.svelte](file://wsl.localhost/Ubuntu/home/mikhailryu/projects/mikhagbf/src/routes/landing/+page.svelte) — Meta tag wording update.
* [tests/smoke.playwright.ts](file://wsl.localhost/Ubuntu/home/mikhailryu/projects/mikhagbf/tests/smoke.playwright.ts) — Smoke route redirect assertion.

---

## Suggested Verification Commands

```bash
bun run check
bun run build
bun run test
bun run test:e2e
```
