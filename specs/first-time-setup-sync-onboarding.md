# First-Time Setup And Sync Onboarding

## Goal

Improve the new-user path from registration/login to usable roster data by clarifying setup, sync/import, starter account utilities, export, and backup expectations.

## Current State

Current docs and UI already include the core pieces, but the first-time path is fragmented:

- `README.md` explains the app as a GBF roster manager and mentions `/sync-tool`, `/api/export/roster`, and `/backup`, but its baseline/version wording is stale and does not clearly describe the first-time user journey.
- `docs/SETUP.md` focuses on local developer setup, not product/user onboarding after account creation.
- `PROJECT_CONTEXT.md` correctly states Token + PIN auth, wiki sync, export, backup, and setup utilities, but it is agent-oriented.
- `docs/API.md` documents auth, sync import APIs, export, backup, and setup reset/seed APIs.
- `src/routes/landing/+page.svelte` already explains Token + PIN login, no email/usernames, sync, and external AI exports.
- `src/routes/welcome/+page.svelte` already warns that the recovery token is shown once, requires a saved-token checkbox, and explains Token + PIN login.
- `src/routes/sync-tool/+page.svelte` explains same-origin proxy sync, the fetch/import/audit flow, and that the registry should be synced before marking ownership.
- `src/routes/setup/+page.svelte` exposes Reset to Clean Slate and Create Simple Account, but its copy is terse and does not point users toward sync/export/backup next steps.
- `src/routes/export/+page.svelte` clearly distinguishes external AI export from backup and links to Backup Tools.
- `src/routes/backup/+page.svelte` clearly distinguishes full database backup from AI export and links to Account setup utilities.

The main gap is not missing functionality. It is first-time orientation: a new user needs a clear "what to do next" path after registration/login, and docs should explain how sync, starter setup, export, and backup relate.

## Recommendation

Make a small copy/docs cleanup. Do not change behavior.

Recommended implementation:

1. Update `README.md` with a compact "First-time app setup" section:
   - Create account with Token + PIN; no email is required.
   - Save the 20-digit recovery token safely because it is shown once.
   - Use `/sync-tool` to import registry data from GBF Wiki.
   - Re-sync preserves user-managed ownership, copy state, and notes.
   - Use `/setup` only when intentionally clearing the account or creating the Rank 120 Wind Omega starter account.
   - Use `/export` for external AI analysis.
   - Use `/backup` before destructive restore or major manual changes.
2. Update `docs/SETUP.md` with a short split between:
   - local developer setup
   - first-time app data setup after registration
3. Update `PROJECT_CONTEXT.md` only if a compact consistency note is needed for first-time onboarding.
4. Update `src/routes/setup/+page.svelte` copy:
   - Clarify both utilities are destructive/account-scoped.
   - Explain Reset to Clean Slate preserves registry rows but deletes user-managed state.
   - Explain Create Simple Account clears existing state first, then creates a Rank 120 Wind Omega starter setup.
   - Recommend exporting a backup first if the account contains data the user may want to recover.
   - Add small next-step links after success or in helper copy: Sync Tool, Roster, Export, Backup as appropriate.
5. Update `src/routes/sync-tool/+page.svelte` copy lightly:
   - Clarify that sync imports the shared registry catalog from GBF Wiki.
   - Clarify that registry sync should preserve user-managed ownership/copy notes and does not intentionally overwrite user copy state.
   - Keep the same fetch -> import -> audit flow.
6. Update `src/routes/export/+page.svelte` only if needed for cross-link consistency:
   - Keep export described as external AI analysis, not restore.
   - Link back to Sync Tool when registry is missing.
7. Update `src/routes/backup/+page.svelte` only if needed for cross-link consistency:
   - Keep backup described as full database backup, not AI export.
   - Reinforce backup before destructive restore or major manual changes.

## Acceptance Criteria

- README has a clear first-time user setup path from account creation to usable roster data.
- Docs mention Token + PIN auth requires no email.
- Docs and UI tell users to save the recovery token safely and not expect recovery if lost.
- Sync Tool copy explains it imports character, weapon, and summon registry data from GBF Wiki.
- Sync Tool copy explains re-sync preserves user-managed ownership, copy state, and notes.
- Setup page copy clearly states Reset to Clean Slate is destructive and account-scoped.
- Setup page copy clearly states Create Simple Account clears existing account state first and creates the Rank 120 Wind Omega starter setup.
- Setup/Backup copy recommends exporting a backup before destructive restore or major manual changes.
- Export copy remains clear that roster export is for external AI analysis and is separate from backup.
- Backup copy remains clear that backup is for database portability/restore and is separate from AI export.
- No app behavior changes are made.
- No API contract changes are made.
- No schema changes are made.
- No migrations are created or edited.
- No production action is taken.

## Files Likely Affected

Likely:

- `README.md`
- `docs/SETUP.md`
- `src/routes/setup/+page.svelte`
- `src/routes/sync-tool/+page.svelte`

Optional, only if needed for consistency:

- `PROJECT_CONTEXT.md`
- `src/routes/export/+page.svelte`
- `src/routes/backup/+page.svelte`

Probably not needed:

- `docs/API.md`, unless implementation finds setup/sync API docs contradict the final copy.

## Out Of Scope

- Changing registration, login, token, or PIN behavior.
- Adding new onboarding state, database columns, or account flags.
- Changing sync import behavior.
- Changing setup/reset/seed behavior.
- Changing export or backup contracts.
- Adding migrations.
- Running production sync, setup, backup, restore, or deploy actions.
- Building a full onboarding wizard.
- Broad visual redesign.

## Risks

- Overexplaining first-time setup can make pages noisier. Mitigation: keep UI copy compact and put details in docs.
- Saying sync "preserves" user data too broadly could imply every field is immutable. Mitigation: phrase it as preserving user-managed ownership/copy state and notes during registry re-sync, matching current project rules.
- Setup utilities are destructive. Mitigation: keep destructive warnings prominent and avoid language that makes starter setup seem reversible.
- Backup guidance can imply users should restore casually. Mitigation: recommend backup before destructive actions, but keep restore framed as dangerous and explicit-confirmation only.
- README/docs can drift from UI if future onboarding changes are made. Mitigation: keep the checklist simple and link to actual routes.

## Rollback Notes

- Revert docs copy if the first-time path is inaccurate or too verbose.
- Revert UI copy changes if they add noise or confuse destructive setup flows.
- No data rollback is required because implementation should be copy/docs-only.
- No production rollback is required because no production commands should be run.

## Suggested Verification Commands

For docs and Svelte copy changes:

```bash
bun run check
git diff --check
```

Optional targeted inspection:

```bash
rg -n "Token \\+ PIN|recovery token|sync-tool|GBF Wiki|Create Simple Account|Rank 120 Wind Omega|external AI analysis|backup" README.md docs/SETUP.md PROJECT_CONTEXT.md src/routes/setup/+page.svelte src/routes/sync-tool/+page.svelte src/routes/export/+page.svelte src/routes/backup/+page.svelte
```
