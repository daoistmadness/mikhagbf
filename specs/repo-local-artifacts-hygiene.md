# Repo Local Artifacts Hygiene

## Goal

Prevent accidental commits of local Wrangler helpers, D1 backups, temporary files, and agent-tooling artifacts left behind after recent release work.

## Current State

`git status --short` currently shows these untracked artifacts:

- `.agents/`
- `.tmp/`
- `backups/`
- `skills-lock.json`

The current `.gitignore` already ignores generated dependency, SvelteKit, Wrangler, Playwright, scratch, and static-output paths:

- `node_modules/`
- `.svelte-kit/`
- `.wrangler/`
- `wrangler-state/`
- `playwright-report/`
- `test-results/`
- `test-failure.png`
- `.sisyphus/`
- `scratch/`
- `static/*` except `static/og-image.png`

It does not currently ignore `.agents/`, `.tmp/`, `backups/`, or `skills-lock.json`.

## Artifact Review

### `.tmp/`

Observed files include release and Wrangler-runtime helper artifacts:

- `.tmp/phase3b2-row-counts.sql`
- `.tmp/run-wrangler.ps1`
- `.tmp/win-wrangler/package.json`
- `.tmp/wrangler-config/.wrangler/metrics.json`

Recommendation: ignore `.tmp/`.

Reasoning: this path is local working state and contains release/runtime scratch files that should not affect application behavior. It is safe to keep locally and unsafe to accidentally commit.

### `backups/`

Observed file:

- `backups/d1/pre-phase3b2-backup-20260606-0935.sql`

Recommendation: ignore `backups/`.

Reasoning: production D1 backups may contain private operational data. They should remain local or be moved to private storage, not committed to the repository.

### `.agents/`

Observed files are Cloudflare agent skill documents:

- `.agents/skills/agents-sdk/SKILL.md`
- `.agents/skills/cloudflare/SKILL.md`
- `.agents/skills/cloudflare-email-service/SKILL.md`
- `.agents/skills/durable-objects/SKILL.md`
- `.agents/skills/sandbox-sdk/SKILL.md`
- `.agents/skills/web-perf/SKILL.md`
- `.agents/skills/workers-best-practices/SKILL.md`
- `.agents/skills/wrangler/SKILL.md`

Recommendation: leave for separate review before deciding whether to track or ignore.

Reasoning: `AGENTS.md` references `.agents/skills/` as a source of truth for Cloudflare skills, so ignoring it blindly could conflict with documented workflow. It may be intentional repo-managed agent tooling, but it was also introduced as a local untracked artifact. Decide separately whether this directory belongs in the repo, should move to user-level tooling, or should be ignored.

### `skills-lock.json`

Observed as a skill lock file containing skill source names and hashes.

Recommendation: leave for separate review before deciding whether to track or ignore.

Reasoning: the file may make agent-skill installation reproducible, but it also appears related to local agent tooling and not app runtime behavior. It should be reviewed together with `.agents/`.

## Proposed Implementation

If approved, make a small `.gitignore`-only patch:

```gitignore
.tmp/
backups/
```

Do not delete local files in the implementation patch.

Do not add `.agents/` or `skills-lock.json` to `.gitignore` until their intended repo ownership is decided.

## Files To Create Or Modify

- `.gitignore` — add ignore rules for `.tmp/` and `backups/` only.

No application source files, tests, schema files, migrations, production config, or API docs should change.

## Acceptance Criteria

- `.tmp/` no longer appears in `git status --short`.
- `backups/` no longer appears in `git status --short`.
- `.agents/` remains visible as untracked unless separately approved for tracking or ignoring.
- `skills-lock.json` remains visible as untracked unless separately approved for tracking or ignoring.
- No local files are deleted.
- No database schema, migration, API contract, runtime behavior, or production configuration changes are made.
- The patch is limited to `.gitignore` unless explicit approval expands the scope.

## Out Of Scope

- Deleting `.tmp/`, `backups/`, `.agents/`, or `skills-lock.json`.
- Committing production D1 backup files.
- Changing Cloudflare, Wrangler, D1, or Pages configuration.
- Changing app routes, API behavior, tests, schema, migrations, or docs outside this spec.
- Deciding final ownership of `.agents/` and `skills-lock.json`.
- Running production commands.

## Risks

- Ignoring `backups/` could hide useful local release evidence from `git status`; mitigation is to record release backup filenames in release notes while keeping SQL files private.
- Ignoring `.tmp/` could hide stale local helper scripts; mitigation is to treat `.tmp/` as disposable scratch and inspect it manually when debugging.
- Tracking `.agents/` without review could vendor external skill docs into the repo unexpectedly.
- Ignoring `.agents/` without review could contradict `AGENTS.md`, which currently references `.agents/skills/`.
- Tracking `skills-lock.json` without review could create maintenance churn if skill hashes update frequently.

## Rollback Notes

- Revert the `.gitignore` additions if `.tmp/` or `backups/` need to become visible again.
- No data rollback is required because the proposed implementation does not delete files.
- If a backup file is accidentally staged before this hygiene patch lands, unstage it with `git restore --staged <path>` and keep the file local or move it to private storage.

## Suggested Verification Commands

```bash
git status --short
git diff -- .gitignore
git diff --check
```

Optional inspection before implementation:

```bash
find .tmp -maxdepth 3 -type f | sort
find backups -maxdepth 3 -type f | sort
find .agents -maxdepth 3 -type f | sort
```
