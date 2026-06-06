# Agent Tooling Ownership Review

## Goal

Decide whether repo-local Cloudflare agent skills and `skills-lock.json` should be tracked, ignored, moved, or replaced by documented installation steps.

## Current State

`git status --short` currently shows:

- `.agents/`
- `skills-lock.json`

`.gitignore` does not currently ignore either path.

The `.agents/` tree contains local copies of Cloudflare-related agent skills. A file count check found 359 files under `.agents/`, including skill entrypoints and reference documents for:

- `agents-sdk`
- `cloudflare`
- `cloudflare-email-service`
- `durable-objects`
- `sandbox-sdk`
- `web-perf`
- `workers-best-practices`
- `wrangler`

`skills-lock.json` contains a lock-style map of the same Cloudflare skills, their upstream source (`cloudflare/skills`), skill path, and computed hash.

## Existing References

`SKILL.md` currently points directly at repo-local Cloudflare skill paths:

- `.agents/skills/cloudflare/SKILL.md`
- `.agents/skills/agents-sdk/SKILL.md`
- `.agents/skills/wrangler/SKILL.md`

`AGENTS.md` currently states that `SKILL.md`, `skills/`, and `.agents/skills/` are sources of truth for stack patterns and Cloudflare skills.

`PROJECT_CONTEXT.md` documents the first-party repo `skills/` directory for Drizzle, API, auth, backup/export, and the spec workflow. It does not list `.agents/` as committed project structure.

The existing `skills/` directory is repo-authored project guidance. The `.agents/` directory appears to be imported or generated external skill content, not application runtime code.

## Ownership Options Considered

### Option 1: Track both `.agents/` and `skills-lock.json`

Pros:

- Makes Cloudflare agent skills available to future agents from a fresh clone.
- Preserves exact skill content and hashes used during recent release work.
- Aligns with current `SKILL.md` and `AGENTS.md` references.

Cons:

- Vendors 359 external skill files into the app repository.
- Creates maintenance churn when upstream Cloudflare skills change.
- Blurs ownership between app docs and agent-tool installation artifacts.
- Increases review noise for a repository whose product runtime does not depend on these files.

### Option 2: Ignore both `.agents/` and `skills-lock.json`

Pros:

- Prevents accidental commits of local agent-tooling artifacts.
- Keeps the app repository focused on source, docs, specs, and tests.
- Avoids vendoring external generated docs.

Cons:

- Conflicts with current `SKILL.md` and `AGENTS.md` references unless those docs are updated.
- Future agents may see references to missing files from a fresh clone.
- Loses a repo-local record of the exact imported skill hashes.

### Option 3: Track docs only and ignore generated artifacts

Pros:

- Keeps durable repo guidance in `SKILL.md`, `AGENTS.md`, `PROJECT_CONTEXT.md`, or a dedicated docs file.
- Avoids vendoring large external skill trees.
- Preserves a clear installation or restoration path for agents that need Cloudflare skills.
- Keeps `.agents/` and `skills-lock.json` out of ordinary git status after implementation.

Cons:

- Requires updating references that currently treat `.agents/skills/` as an always-present repo source of truth.
- Agents without the local skill installation may need to install or use plugin-provided Cloudflare skills before Cloudflare-specific work.

### Option 4: Move to user-level tooling

Pros:

- Matches the apparent nature of `.agents/` as local agent tooling rather than app code.
- Avoids repo noise while still allowing this machine to keep the skills.

Cons:

- Moving files is more invasive and not needed to solve accidental commit risk.
- User-level tooling paths can vary across machines and agents.
- Requires documenting install/bootstrap steps anyway.

## Recommendation

Use Option 3: track docs only and ignore generated artifacts.

Recommended implementation, if approved:

1. Add `.agents/` and `skills-lock.json` to `.gitignore`.
2. Update `SKILL.md` so Cloudflare skills are described as optional local/plugin-provided tooling rather than mandatory repo-local files.
3. Update `AGENTS.md` to remove `.agents/skills/` as a repo source of truth and replace it with a note to use installed Cloudflare plugin or local agent skills when available.
4. Optionally add a short docs note, or a compact section in `PROJECT_CONTEXT.md`, explaining that Cloudflare platform guidance may come from installed agent tooling and is not committed app source.

This recommendation keeps the app repo small and reduces accidental commit risk while preserving the workflow intent through docs. It also avoids deleting local files.

## Files Likely Affected

If this spec is approved, likely affected files are:

- `.gitignore`
- `SKILL.md`
- `AGENTS.md`
- `PROJECT_CONTEXT.md` only if the project context should explicitly document agent-tooling ownership

No app source, schema, migration, API, runtime, production config, or generated state should change.

## Acceptance Criteria

- `.agents/` no longer appears in `git status --short`.
- `skills-lock.json` no longer appears in `git status --short`.
- `.agents/` files are not deleted.
- `skills-lock.json` is not deleted.
- `SKILL.md` no longer implies that `.agents/skills/*` must exist in a fresh checkout.
- `AGENTS.md` no longer names `.agents/skills/` as a committed repo source of truth unless the implementation explicitly chooses to track it instead.
- Any remaining Cloudflare-skill guidance points to installed/plugin-provided skills or clearly optional local tooling.
- No schema, migrations, API contracts, runtime code, production config, or generated files are modified.

## Out Of Scope

- Deleting `.agents/`.
- Deleting `skills-lock.json`.
- Moving files to user-level tooling.
- Installing, upgrading, or fetching Cloudflare skills.
- Changing Cloudflare MCP configuration.
- Changing application source, tests, schema, migrations, API contracts, runtime behavior, or production config.
- Committing the `.agents/` tree or `skills-lock.json` unless the user explicitly rejects the recommended model.

## Risks

- If `.agents/` is ignored and docs are not updated, future agents may follow stale paths and fail to load Cloudflare-specific guidance.
- If `.agents/` is tracked, future diffs may include large upstream-generated documentation changes unrelated to product work.
- If `skills-lock.json` is ignored, exact upstream skill hashes are no longer stored in git; the mitigation is to document installation expectations rather than pinning local generated state.
- If docs are changed too broadly, the patch could drift beyond ownership clarification; keep wording small and focused.

## Rollback Notes

- To reverse ignore behavior, remove `.agents/` and `skills-lock.json` from `.gitignore`.
- To restore the previous wording, revert the small `SKILL.md` and `AGENTS.md` documentation edits.
- No data rollback is needed because the recommended implementation does not delete or move local files.
- If `.agents/` or `skills-lock.json` are accidentally staged, unstage them with `git restore --staged .agents skills-lock.json`.

## Suggested Verification Commands

```bash
git status --short
git diff -- .gitignore SKILL.md AGENTS.md PROJECT_CONTEXT.md
git diff --check
```

Optional inspection before implementation:

```bash
find .agents -maxdepth 4 -type f | sort | head -80
sed -n '1,220p' skills-lock.json
rg -n "\\.agents|skills-lock|Cloudflare skills|agent tooling" SKILL.md AGENTS.md PROJECT_CONTEXT.md docs specs
```
