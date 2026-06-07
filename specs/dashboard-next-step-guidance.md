# Dashboard Next-Step Guidance Polish

## Goal

Improve the authenticated home/dashboard experience so users can quickly understand what to do next after login, especially for new or partially set up accounts.

## Current State

The authenticated dashboard already has useful data and a first-run checklist:

- `src/routes/+page.ts` loads existing status data in parallel:
  - owned character, weapon, and summon totals
  - registry character, weapon, and summon totals
  - teams
  - grids
  - recurring tasks
  - readiness data
- `src/routes/+page.svelte` renders:
  - dashboard summary cards
  - an "Account setup" checklist
  - empty-account guidance
  - grid health
  - task progress
  - quick actions
- The checklist already infers useful setup state from existing loaded data:
  - registry synced
  - owned characters marked
  - weapon/summon copies added
  - first grid created
  - first team created
- `src/routes/welcome/+page.svelte` clearly explains Token + PIN auth, no email, and the one-time recovery token rule.
- `src/routes/setup/+page.svelte` explains destructive account reset and Rank 120 Wind Omega starter utilities, with backup guidance.
- `src/routes/sync-tool/+page.svelte` explains GBF Wiki registry sync, proxy behavior, and preservation of user-managed ownership/copy state/notes.
- `src/routes/export/+page.svelte` explains schema `2.2.0` and external AI analysis.
- `src/routes/backup/+page.svelte` explains schema `9`, schema `8`/`7` compatibility, and destructive restore safety.

Gaps and inconsistencies:

- Dashboard hero copy says the dashboard surfaces account shape "instead of instructions", but the page already contains the setup checklist. This conflicts with the desired next-step guidance.
- Quick actions still include `/advisor` and "AI Advisor" wording, while current product positioning is structured export for external AI analysis, not an in-app AI chatbot.
- Dashboard wording still says "AI-ready" in multiple places. Existing newer copy elsewhere prefers "external AI analysis" or "structured roster export."
- The "Token + PIN saved" checklist item is marked complete for any authenticated user, which is technically reasonable, but its description could better remind users that the recovery token was shown once and should be stored safely without displaying or requesting token/PIN values.
- The empty-account section offers sync and backup restore, but it could also mention the optional starter account utility more clearly.
- The checklist has no explicit backup safety step before destructive setup/reset or major manual changes.
- Authenticated users can reach setup/sync/export/backup from separate pages, but dashboard next-step ordering could better map the recommended journey:
  1. confirm token/PIN saved
  2. sync registry data
  3. mark roster ownership and copies
  4. optionally use starter setup
  5. build grids and teams
  6. export for external AI analysis
  7. back up before destructive changes or major manual edits

## Recommendation

Make a small dashboard copy/UI polish. Do not change app behavior.

Recommended implementation:

1. Keep using the existing `src/routes/+page.ts` loader data.
   - Do not add new API calls or database queries unless implementation finds a clear correctness gap and receives separate approval.
2. Update dashboard hero copy:
   - Frame the dashboard as an operational next-step guide plus current account summary.
   - Keep privacy-first language concise.
   - Avoid saying the dashboard is not instructional.
3. Refine `quickActions`:
   - Replace `/advisor` / "AI Advisor" with `/export` / "Export for external AI analysis" or similar.
   - Keep actions focused on setup/sync/roster/grids/teams/export/backup.
   - Avoid promising in-app AI chat.
4. Refine the onboarding checklist copy:
   - "Token + PIN saved" should remind users that the recovery token was shown once and must be stored safely.
   - "Sync wiki registry" should point to `/sync-tool`.
   - Ownership/copy steps should mention roster QoL notes only if concise.
   - Grid/team steps should stay focused on building useful account context.
   - Export step should say structured export for external AI analysis.
   - Add or repurpose a final safety step for Backup before destructive setup/reset or major manual changes.
5. Improve empty-account guidance:
   - Primary CTA: Sync Catalog from Wiki.
   - Secondary CTA: Upload/restore backup.
   - Optional CTA: Account Setup utilities for intentional clean slate or Rank 120 Wind Omega starter account.
   - Keep destructive language brief and link to `/setup` rather than duplicating all setup warnings.
6. Align "No setup blockers found" state:
   - Replace the `/advisor` CTA with `/export`.
   - Use external-AI export wording.
7. Preserve route protection and page behavior:
   - `/` remains authenticated.
   - No changes to `/welcome`, `/setup`, `/sync-tool`, `/export`, or `/backup` unless a tiny copy/link consistency tweak is clearly needed and separately approved in implementation scope.

## Acceptance Criteria

- Dashboard gives a clear next-step path for new or partially configured accounts.
- Dashboard uses Token + PIN wording safely without displaying, collecting, or storing token/PIN values.
- Dashboard reminds authenticated users to keep their recovery token saved safely, without implying token recovery exists.
- Dashboard points users to `/sync-tool` for GBF Wiki registry sync.
- Dashboard points users to roster ownership/copy pages before grids/teams/exports.
- Dashboard mentions `/setup` as optional and destructive/account-scoped where appropriate.
- Dashboard points users to `/export` for structured roster export for external AI analysis.
- Dashboard points users to `/backup` before destructive setup/reset, restore, or major manual changes.
- Dashboard no longer promises or foregrounds an in-app AI advisor/chat experience.
- Existing loaded data is reused.
- No new database queries are added unless separately approved.
- No schema changes are made.
- No migrations are created or edited.
- No API contracts are changed.
- No auth/private route behavior changes are made.
- No production action is taken.
- No broad redesign is performed.

## Files Likely Affected

Likely:

- `src/routes/+page.svelte`

Possible, only for very small link/copy consistency if implementation finds a clear mismatch:

- `src/routes/setup/+page.svelte`
- `src/routes/sync-tool/+page.svelte`
- `src/routes/export/+page.svelte`
- `src/routes/backup/+page.svelte`

Probably not needed:

- `src/routes/+page.ts`, because it already loads enough status data.
- `src/routes/welcome/+page.svelte`, because token/PIN guidance is already strong there.
- API routes, services, schema, migrations, and production config.

## Out Of Scope

- Adding onboarding database state or completion flags.
- Adding new dashboard API endpoints.
- Adding new database queries without separate approval.
- Changing Token + PIN auth behavior.
- Displaying, recovering, or re-requesting the recovery token.
- Changing setup reset/seed behavior.
- Changing sync/import behavior.
- Changing export or backup contracts.
- Adding an in-app AI chatbot or advisor flow.
- Broad dashboard redesign.
- Schema changes or migrations.
- Production deploys or production data actions.

## Risks

- Adding too many steps can make the dashboard noisy. Mitigation: keep checklist copy compact and use existing route links instead of long explanations.
- The dashboard cannot know whether a user truly saved their recovery token. Mitigation: phrase the token item as a safety reminder, not a verified fact.
- Adding a backup step could imply backup is required for every small edit. Mitigation: recommend backup before destructive actions or major manual changes, not routine edits.
- Removing `/advisor` from dashboard CTAs could hide an existing route if it is still intentionally supported. Mitigation: the current product direction prefers export for external AI analysis; if `/advisor` remains important, review it as a separate feature.
- New copy could drift from setup/sync/export/backup pages. Mitigation: reuse wording already established on those pages.

## Rollback Notes

- Revert `src/routes/+page.svelte` copy/CTA changes if the dashboard becomes less clear or if `/advisor` must remain a primary route.
- No data rollback is required because implementation should be UI/copy-only.
- No production rollback is required because no production commands should be run.
- If implementation accidentally adds loader/API behavior, revert that behavior and return to copy-only scope.

## Suggested Verification Commands

For dashboard Svelte copy changes:

```bash
bun run check
git diff --check
```

If implementation updates E2E-visible dashboard CTAs or labels, optionally run:

```bash
bun run test:e2e -- tests/e2e/smoke.playwright.ts
```

Optional focused inspection:

```bash
rg -n "AI Advisor|advisor|AI-ready|external AI|Token \\+ PIN|recovery token|sync-tool|backup|setup|starter" src/routes/+page.svelte src/routes/setup/+page.svelte src/routes/sync-tool/+page.svelte src/routes/export/+page.svelte src/routes/backup/+page.svelte
```
