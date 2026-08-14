# [HISTORICAL CUTOVER ARTIFACT] Zero-Downtime Rollback Runbook: TanStack Start → SvelteKit

> [!WARNING]
> **HISTORICAL CUTOVER ARTIFACT ONLY**
>
> This runbook describes the former SvelteKit / Cloudflare Pages initial cutover rollback path from August 2026 and **must not be used as the active production rollback procedure**.
>
> - Active production is TanStack Start running on Cloudflare Worker `gbf-account-manager-production`.
> - Production D1 is at migration `0012_tidy_timeslip.sql` which dropped the legacy `routine_tasks` table required by the archived SvelteKit app.
> - Switching DNS back to the archived Pages deployment is not an approved rollback path and would fail due to schema incompatibility.
>
> For the **active production rollback procedure** (redeploying a known-good commit via Alchemy with explicit owner approval), refer to [`docs/RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md#10-rollback-runbook).

---

## 1. PRE-CUTOVER AUDIT CHECKLIST

Before performing any production routing changes:
1. Verify that Cloudflare Pages deployment `gbf-account-manager` remains active.
2. Confirm D1 database `gbf-account-db` has a complete SQL snapshot backup:
   ```bash
   npx wrangler d1 backup create gbf-account-db
   ```
3. Run `bun run test:e2e` against local SvelteKit server (`http://localhost:3000`) to confirm 100% test pass.

---

## 2. EMERGENCY ROLLBACK STEPS

In the event of runtime failures, performance degradation, or authorization anomalies post-cutover:

### Step 1: Revert Cloudflare Routing / DNS
- Point domain DNS / Custom Domain back to Cloudflare Pages project `gbf-account-manager`.
- Time to effect: `< 60 seconds` (Cloudflare Edge proxy switch).

### Step 2: Verify SvelteKit Live Health
- Access `https://[domain]/api/health` and verify:
  - `status: "healthy"`
  - `d1_binding_exists: true`
  - `db_query_succeeds: true`

### Step 3: Run Parity Oracle Suite
- Run `bun run test:e2e` to confirm all 40 E2E tests pass against the restored SvelteKit deployment.

---

## 3. DATA INTEGRITY ASSURANCE

- **Schema Safety**: The database schema in `schema.ts` is shared byte-for-byte between both implementations. No column renames, drops, or destructive migrations are applied.
- **Session Continuity**: Both SvelteKit and TanStack Start read the `auth_session` cookie and validate sessions against the same `sessions` table in D1. User logins remain active across rollbacks.
