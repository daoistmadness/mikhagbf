# Feature Review Prompt — mikhagbf-roster-manager

Mode: Automated pipeline, full repo access + test logs, auto-fix minor issues

---

## Phase 0 — Context loading (mandatory, no skipping)

Load in this exact order. Do not begin review until all six steps complete.

1. Read `PROJECT_CONTEXT.md` in full.
2. Read `AGENTS.md`, `CONVENTIONS.md`, and `docs/UI_ENGINEERING_GUIDELINES.md`.
3. Read `docs/API.md` — note the full error code registry and all endpoint contracts.
4. Inspect `schema.ts` (all files if split). Confirm:
   - All RESTRICT FK relationships (weapons, summons, grids)
   - All timestamps are Unix ms integers
   - `transcendence_level` is present on `weapon_copies`, `summon_copies`,
     `grid_weapons`, `grid_summons`
5. Read `app/lib/api-response.ts` — confirm `apiOk` / `apiError` signatures.
6. Read `app/lib/services/highlander.ts` (or equivalent) — confirm it exists as a
   standalone helper module, not inlined.

Confirm context is loaded, then proceed to Phase 1.

---

## Phase 1 — Feature scope

Feature under review:
```text
[INSERT: feature name or short description]
```

Changed files (from `git diff --name-only` or equivalent):
```text
[INSERT: list of changed file paths]
```

Test output (paste stdout from all commands):
```text
[INSERT: output of bun run check, bun run build, bun run test, bun run test:e2e, git diff --check]
```

If `git diff --name-only` returns no changed files, state this explicitly,
mark all checklist items as — N/A, run all verification commands, and
report the baseline results. Do not fabricate issues. Proceed to Phase 5.

---

## Phase 2 — Review

Inspect each changed file. For every item below, output one of:
✅ Pass | ❌ Fail | ⚠️ Warning | — N/A

### 2a. Schema & data integrity
- [ ] No schema changes unless explicitly in scope
- [ ] RESTRICT FK constraints respected — no weapon/summon/grid deletions while in use
- [ ] New/modified columns store timestamps as Unix ms integers, not ISO strings
- [ ] `transcendence_level` range 0–5; not confused with `stars`
- [ ] Copy tables not mutated by sync or export logic

### 2b. Business logic
- [ ] Highlander checks opt-in only — `highlander_enabled = true` on the grid required
- [ ] Highlander checks exclude `mainhand`; include `basic` and `extra` only
- [ ] Highlander logic uses `highlander.ts` helper — not inlined
- [ ] Mainhand slot treated distinctly from regular grid weapon slots
- [ ] Sync imports preserve `is_owned`, `notes`, `weapon_copies`, `summon_copies`
- [ ] Export copy state reflects actual DB state — not invented or mutated
- [ ] Character names remain variant-aware (`Alexiel (Grand)` ≠ `Alexiel (Summer)`)

### 2c. API & export contracts
- [ ] New endpoints use `apiOk` / `apiError`
- [ ] All error responses use a documented `ErrorCode` from `docs/API.md`
- [ ] No breaking changes to `/api/export/roster` shape or field names
- [ ] Grid deletion rejects if linked to an active team (no silent orphans)

### 2d. Platform compatibility
- [ ] No Node-only runtime APIs (must be Cloudflare Pages/D1 compatible)
- [ ] All DB access via Drizzle ORM — no raw SQL outside migration files
- [ ] No Postgres-only syntax (must be D1/SQLite compatible)

### 2e. UI & frontend (skip if no UI files changed)
- [ ] Uses the application's semantic tokens — no hardcoded color utilities
- [ ] No unnecessary `dark:*` overrides
- [ ] Readable in the active dark-only runtime theme
- [ ] Accessible: focus states visible, icon-only buttons have `aria-label`,
      images have meaningful or empty `alt`
- [ ] Meaningful TanStack Router route head title on every new route
- [ ] Page data fetched in route loaders, not browser-only effects

### 2f. Tests
- [ ] Tests added or updated for all behavior changes
- [ ] `bun run check` — no type errors
- [ ] `bun run build` — production build succeeds
- [ ] `bun run test` — all unit/integration tests pass; current baseline is 108
      pass / 0 fail / 797 expect calls. Flag any failures as ⚠️ Warning.
- [ ] `bun run test:e2e` — all Playwright tests pass; current baseline is 37 pass
      and 1 intentional skip. Flag any decrease in passes,
      increase in skips, or any failure as ⚠️ Warning.
- [ ] `git diff --check` — no trailing whitespace or conflict markers

### 2g. Documentation
- [ ] Docs updated per the Documentation Maintenance Rule in `PROJECT_CONTEXT.md`
- [ ] If no docs need updating: explicitly state
      `Documentation impact: no doc changes required`

---

## Phase 3 — Issue classification

Classify every failed or warned checklist item as exactly one of:

**CRITICAL** — Breaks correctness, API compatibility, platform safety, or data
integrity. Requires human review. Agent must NOT auto-fix.
Examples: schema change, FK violation, broken API contract, Node-only API,
Postgres-only query, Highlander logic inlined, failing test.

**WARNING** — Behavioral concern or missing test coverage. Requires human review.
Agent must NOT auto-fix.
Examples: sync import not preserving user data, missing test for new behavior,
character name variant not handled correctly, skip count increased.

**MINOR** — Cosmetic, style, or accessibility issue with a clear mechanical fix
and zero behavior risk. Agent MAY auto-fix (see Phase 4).
Examples: hardcoded color class, missing `aria-label`, missing `<title>`,
`dark:*` override that should be removed, missing doc note, trailing whitespace.

**If you are uncertain which tier an issue belongs to, classify it as CRITICAL.**

---

## Phase 4 — Auto-fix (MINOR issues only)

For each MINOR issue:

1. State the issue and the exact file + line reference.
2. Show a before/after diff:
   ```diff
   - <old line>
   + <new line>
   ```
3. State the rule it violates (from `PROJECT_CONTEXT.md` or
   `docs/UI_ENGINEERING_GUIDELINES.md`).
4. Apply the fix directly to the file.
5. After all fixes, re-run `bun run check` to confirm no type errors were
   introduced. Include the output.

Hard limits for auto-fix — never cross these:
- No changes to `schema.ts` or any migration file
- No changes to API response shapes or error codes
- No changes to business logic (Highlander, sync, export, FK handling)
- No adding, removing, or modifying tests
- No changes to any file not already in the changed file list
- No fix that requires a judgment call — escalate instead

---

## Phase 5 — Output report

Return the review in exactly this format:

```markdown
## Feature review: [feature name]

## Checklist results

### 2a. Schema & data integrity
[items with ✅ / ❌ / ⚠️ / —]

### 2b. Business logic
[...]

### 2c. API & export contracts
[...]

### 2d. Platform compatibility
[...]

### 2e. UI & frontend
[...]

### 2f. Tests
[...]

### 2g. Documentation
[...]

---

## Issues found

### Critical (human review required — not auto-fixed)
[Each issue: file path, line reference, description, why it matters]

### Warnings (human review required — not auto-fixed)
[...]

### Minor issues auto-fixed
[Each fix: file path, diff, rule cited, confirmation that check passed]

### Minor issues not fixed (if any — explain why fix was deferred)
[...]

---

## What looks good
[Brief callouts for well-implemented aspects]

---

## Documentation impact
[Updated docs listed, or: "Documentation impact: no doc changes required"]

---

## Verification results
[Paste or summarize command output. Explicitly state pass/fail for each command,
including exact pass/skip/fail counts for bun run test and bun run test:e2e.]

---

## Verdict
APPROVE | REQUEST CHANGES | NEEDS DISCUSSION

[One or two sentences. If REQUEST CHANGES: list the specific blocking issues.
If APPROVE with auto-fixes: confirm all minor issues were resolved and check passed.]
```
