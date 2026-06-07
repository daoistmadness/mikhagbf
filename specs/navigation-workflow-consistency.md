# Navigation Workflow Consistency Polish

## Goal

Make app navigation labels, order, and helper text better match the current user workflow and product language.

## Current State

Main authenticated navigation is defined in `src/routes/+layout.svelte`:

- Desktop drawer groups:
  - `Dashboard`: `Home`, `Readiness`, `Profile & Account`
  - `Roster`: `Characters`, `Weapons`, `Summons`
  - `Builds`: `Grids`, `Teams`
  - `Routine`: `Tasks`
  - `Data`: `Sync Wiki Data`, `Backup / Restore`
  - `Analysis`: `Prompt Builder`, `Structured Export`
- Mobile bottom navigation:
  - `Home`, `Roster`, `Grids`, `Tasks`, `Prompts`
- Mobile top action:
  - `/advisor` button labeled `Advisor`
- Layout metadata still says exports are for "AI advisor analysis."

Adjacent navigation surfaces:

- `src/lib/components/AccountMenu.svelte` includes `Profile & Account`, `Backup & Restore`, and `Setup Tools`.
- Recent dashboard polish in `src/routes/+page.svelte` now points users toward:
  - Sync registry
  - Manage roster
  - Add copy state
  - Build grids
  - Export for external AI review
  - Backup data before destructive changes
- Setup, Sync Tool, Export, and Backup page copy already support the intended user flow:
  - `/setup` is destructive/account-scoped and includes starter utilities.
  - `/sync-tool` imports GBF Wiki registry data and preserves user-managed state on re-sync.
  - `/export` is structured roster export for external AI analysis.
  - `/backup` is full database backup/restore and explicitly separate from export.

Gaps and inconsistencies:

- `/advisor` is still foregrounded in the app shell even though current product language should avoid in-app AI advisor/chat positioning.
- `Analysis` groups `Prompt Builder` before `Structured Export`, while the current primary output flow is structured export for external AI analysis.
- `Data` combines first-time setup/sync and destructive backup/restore, which makes the new-user workflow less clear.
- `Setup Tools` lives only in the account menu, even though recent onboarding copy treats setup/starter utilities as part of the first-time flow.
- Mobile bottom navigation still ends with `Prompts`, which conflicts with the recent dashboard choice to foreground `/export`.
- Layout `<svelte:head>` metadata says "AI advisor analysis", which is stale against external-AI export wording.
- `tests/smoke.playwright.ts` currently asserts existing labels such as `Prompt Builder`, `Structured Export`, and `Backup / Restore`, so any label changes must update the smoke expectations.
- `tests/ui-check.js` appears stale for dashboard quick-action labels and should not be expanded unless it is still part of an active verification path.

## Recommendation

Make a small app-shell navigation/copy polish. Preserve routes and behavior.

Recommended implementation:

1. Update `src/routes/+layout.svelte` navigation groups to reflect workflow order:
   - `Start`
     - `Dashboard`
     - `Setup`
     - `Sync`
   - `Roster`
     - `Characters`
     - `Weapons`
     - `Summons`
   - `Build`
     - `Grids`
     - `Teams`
     - `Readiness`
   - `Routine`
     - `Tasks`
   - `Output & Safety`
     - `Export`
     - `Backup`
     - `Profile`
2. Keep existing route paths:
   - `/`
   - `/setup`
   - `/sync-tool`
   - `/roster/characters`
   - `/roster/weapons`
   - `/roster/summons`
   - `/grids`
   - `/teams`
   - `/readiness`
   - `/recurring-tasks`
   - `/export`
   - `/backup`
   - `/profile`
3. Remove `/advisor` from primary app shell navigation:
   - Remove top mobile `Advisor` button.
   - Replace mobile bottom `Prompts` with `Export`.
   - Do not delete the `/advisor` route in this polish. If the route should be deprecated or removed, handle that in a separate spec.
4. Update layout metadata:
   - Replace "AI advisor analysis" with "external AI analysis" or "structured roster export."
   - Do not change route metadata broadly in this spec.
5. Keep account menu behavior mostly unchanged:
   - `Profile & Account`, `Backup & Restore`, and `Setup Tools` can remain.
   - Optional tiny label consistency: `Backup & Restore` -> `Backup` only if it does not reduce safety clarity.
6. Update smoke tests if labels change:
   - `tests/smoke.playwright.ts` app-shell assertions should match the new nav labels.
   - Prefer asserting high-value workflow links (`Setup`, `Sync`, `Characters`, `Grids`, `Teams`, `Readiness`, `Export`, `Backup`) rather than every group label.
7. Avoid broad route/page copy changes:
   - Do not touch setup/sync/roster/grids/teams/export/backup page bodies unless a tiny nav-related label mismatch is discovered during implementation.

## Acceptance Criteria

- Authenticated desktop navigation presents a coherent workflow:
  - first-time flow: `Dashboard`, `Setup`, `Sync`
  - roster flow: `Characters`, `Weapons`, `Summons`
  - build flow: `Grids`, `Teams`, `Readiness`
  - routine flow: `Tasks`
  - output/safety flow: `Export`, `Backup`, `Profile`
- Authenticated mobile navigation no longer foregrounds `/advisor` or `Prompts`.
- App shell copy uses external AI analysis / structured export wording, not in-app AI advisor/chat wording.
- Existing route paths are preserved.
- No route renames are made.
- `/advisor` is not deleted or redirected in this patch.
- Account menu remains usable for profile, backup, setup, and logout.
- Smoke tests are updated only where app-shell label expectations changed.
- No schema changes are made.
- No migrations are created or edited.
- No API contracts are changed.
- No auth/private route behavior changes are made.
- No production action is taken.
- No broad redesign is performed.

## Files Likely Affected

Likely:

- `src/routes/+layout.svelte`
- `tests/smoke.playwright.ts`

Possible, only if a small label consistency fix is clearly useful:

- `src/lib/components/AccountMenu.svelte`
- `tests/e2e/security-boundary.playwright.ts` if private route lists need `/advisor` coverage review

Probably not needed:

- `src/routes/+page.svelte`, because dashboard guidance was already polished.
- `src/routes/setup/+page.svelte`
- `src/routes/sync-tool/+page.svelte`
- `src/routes/export/+page.svelte`
- `src/routes/backup/+page.svelte`
- route files, API handlers, services, schema, migrations, and production config.

## Out Of Scope

- Deleting, redirecting, or renaming `/advisor`.
- Changing public routes or SEO sitemap/robots behavior.
- Changing route protection.
- Changing API/export/backup contracts.
- Adding new routes.
- Adding new database queries or loader data.
- Adding schema changes or migrations.
- Broad navigation redesign, new icons, animations, or layout structure.
- Production deploys or smoke tests.

## Risks

- Removing `/advisor` from primary navigation may surprise users who still use the prompt builder. Mitigation: preserve the route and only remove it from primary navigation; consider a separate deprecation/ownership spec later.
- New nav grouping could make one-click access to `Readiness` or `Profile` move from its old group. Mitigation: keep routes visible in the drawer and update tests to assert important links remain present.
- Renaming `Backup / Restore` to `Backup` could understate destructive restore behavior. Mitigation: keep page copy and Account menu wording safety-forward, or retain `Backup & Restore` where clarity matters.
- Mobile bottom navigation has limited slots. Mitigation: prioritize the most common workflow destinations: Home, Roster, Grids, Tasks, Export.
- Smoke tests may fail if label assertions are not updated with the nav copy. Mitigation: update only the affected assertions and keep tests focused on stable routes.

## Rollback Notes

- Revert `src/routes/+layout.svelte` to restore the previous navigation grouping and `/advisor` primary links.
- Revert `tests/smoke.playwright.ts` label updates if the navigation labels are rolled back.
- No data rollback is required because implementation should be app-shell UI/copy/test-only.
- No production rollback is required because no production commands should be run.

## Suggested Verification Commands

For implementation:

```bash
bun run check
bun run test:e2e -- tests/smoke.playwright.ts
git diff --check
```

If implementation is strictly copy-only and tests are not touched:

```bash
bun run check
git diff --check
```

Optional focused inspection:

```bash
rg -n "Advisor|Prompts|Prompt Builder|Structured Export|AI advisor|external AI|Setup|Sync|Export|Backup" src/routes/+layout.svelte src/lib/components/AccountMenu.svelte tests/smoke.playwright.ts
```
