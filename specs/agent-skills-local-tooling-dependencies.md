# Agent Skills for Local Tooling and Dependency Maintenance

Status: Implemented

## 1. Status

Implemented as repository-owned skill files plus root routing updates. No application code, package dependencies, or lockfiles were changed.

## 2. Summary

Add two repository-owned coding-agent skills after the completed Portless, agent-browser, and dependency-maintenance work in commit `4eec33e`:

- `skills/local-tooling.md` for local dev-server, Portless, agent-browser, Playwright `BASE_URL`, cleanup, and host/certificate handling.
- `skills/dependency-maintenance.md` for Bun-managed package updates, Bun lockfile review, npm-registry inspection, audit triage, and Node/Bun/npm compatibility decisions.

The goal is to make future agent behavior explicit without changing application code, package dependencies, or lockfiles in this specification.

## 3. Existing skill architecture

The repository currently has:

- A root [SKILL.md](/home/mikhailryu/projects/mikhagbf/SKILL.md) that acts as the entry point and routes tasks to sub-skills.
- A small committed skill set under [`skills/`](/home/mikhailryu/projects/mikhagbf/skills) with a template and focused execution skills for schema, API, auth, backup/export, and test updates.
- A task-routing pattern in `AGENTS.md` that tells agents to load the relevant skill before editing.

The current skill layout is narrow and feature-oriented. It does not yet have dedicated guidance for:

- Optional local workstation tooling
- Portless and agent-browser
- Bun lockfile and npm-registry maintenance
- Audit triage and Node/Bun/npm compatibility decisions

## 4. Problem statement

After commit `4eec33e`, the repository documents a more complete local-tooling and dependency-maintenance workflow:

- Portless is optional and routes the existing Wrangler server through a named localhost alias.
- agent-browser is optional and used for exploratory browser verification.
- The repository remains Bun-first with `bun.lock` authoritative.
- Direct localhost development through `./start-dev.sh` remains supported.
- Playwright remains the deterministic regression suite.

Future agents need explicit skill guidance so they do not:

- Treat Portless or agent-browser as required repository dependencies
- Migrate the repo from Bun to npm
- Update Node.js implicitly to satisfy optional tooling
- Reintroduce unreviewed dependency churn or blanket updates
- Commit machine-local browser state, binaries, or certificates

## 5. Goals

- Add a skill for local tooling that covers dev-server startup, Portless, agent-browser, browser state, and cleanup.
- Add a skill for dependency maintenance that covers `package.json`, `bun.lock`, audit triage, and registry inspection.
- Keep the root skill-loading table concise and accurate.
- Update `AGENTS.md` and `PROJECT_CONTEXT.md` so future agents load the right skill at the right time.
- Preserve the existing schema/API/auth/backup/export/Cloudflare skill entries.
- Preserve Bun as the authoritative package manager and keep Portless and agent-browser optional.

## 6. Non-goals

- Editing `SKILL.md`, `AGENTS.md`, `PROJECT_CONTEXT.md`, or any skill file before this spec is reviewed and confirmed.
- Adding or removing application dependencies.
- Modifying source code, tests, lockfiles, or deployment config.
- Reconstructing the unrelated export prompt page/smoke-test work.
- Making Portless or agent-browser a prerequisite for contributor workflows.
- Converting the repository to npm or adding `package-lock.json`.

## 7. Proposed skill files

### Proposed files

- `skills/local-tooling.md`
- `skills/dependency-maintenance.md`

### File selection rationale

Keep the skills separate. The existing skill style favors focused, task-specific files rather than bundling unrelated operating guidance into one broad document.

`skills/local-tooling.md` should cover how to run, verify, and clean up local browser and host tooling.

`skills/dependency-maintenance.md` should cover package updates, lockfile review, and compatibility triage.

## 8. `skills/local-tooling.md` content outline

### Trigger scope

Use when changing or using:

- `start-dev.sh`
- Wrangler local startup and shutdown
- Vite development hosts
- Portless
- agent-browser
- Playwright `BASE_URL`
- Named localhost domains
- Local HTTPS certificates and trust prompts
- Browser profiles, screenshots, downloads, or generated state
- WSL/macOS/Linux/Windows local setup
- Dev-server startup, cleanup, or diagnostics

### Stack / Context

- Bun remains the repository package manager and script runner.
- Portless and agent-browser are optional global workstation tools, not repo dependencies.
- They use a separate Node.js 24 toolchain documented in `docs/SETUP.md`.
- `./start-dev.sh` remains the deterministic entry point for the local stack.
- `http://localhost:3000` remains the supported fallback.
- Portless aliases the existing Wrangler server; it does not replace the app server.
- Playwright remains the deterministic regression framework.

### Patterns

1. Start from `./start-dev.sh up` unless a task explicitly needs named-host routing.
2. Use Portless as a wrapper/alias around the existing Wrangler server, not as a replacement server.
3. Use agent-browser for exploratory inspection, smoke verification, or interactive checks.
4. Use Playwright for deterministic regression assertions.
5. Prefer disposable browser sessions and temporary screenshot paths.
6. Treat WSL certificate trust and privileged-port prompts as explicit, manual decisions.

### Checklist

- [ ] Confirm whether the task needs the localhost fallback, Portless named host, or both.
- [ ] Verify the active `node`, `npm`, `portless`, and `agent-browser` executables before using them.
- [ ] Use the separate Node.js 24 toolchain for optional global tooling.
- [ ] Keep browser sessions disposable.
- [ ] Close agent-browser sessions and remove Portless aliases/routes after verification.
- [ ] Avoid committing screenshots, profiles, downloads, certificates, or other local browser state.
- [ ] Confirm whether `BASE_URL` should target `http://localhost:3000` or the Portless alias.

### Pitfalls

- NEVER treat Portless or agent-browser as required repo dependencies because the repo intentionally supports fallback-only workflows.
- NEVER trust CA prompts or edit host resolution implicitly because those are machine-level decisions.
- NEVER save or commit credentials, PINs, cookies, browser profiles, screenshots with sensitive data, or downloaded browser binaries.
- NEVER assume a Portless alias proves the app server is healthy if the underlying Wrangler process was not verified.
- NEVER use production accounts or real user state for exploratory browser automation without explicit authorization.

### Minimum verification

```bash
./start-dev.sh up
./start-dev.sh status
curl http://localhost:3000
git diff --check
```

When Portless or agent-browser are part of the task, include the relevant optional commands from `docs/SETUP.md` and verify cleanup.

## 9. `skills/dependency-maintenance.md` content outline

### Trigger scope

Use when changing:

- `package.json`
- `bun.lock`
- Direct dependencies or devDependencies
- Package-manager metadata
- Node.js/Bun/npm compatibility documentation
- Package audit findings
- Framework or tooling versions

### Stack / Context

- Bun is authoritative.
- `bun.lock` is authoritative.
- The repository does not migrate to npm unless a separate migration is explicitly approved.
- Read-only npm registry inspection is allowed.
- Node.js baseline changes are separate from ordinary package maintenance.
- Wrangler and Node compatibility must be reviewed explicitly.

### Patterns

1. Prefer narrowly scoped Bun commands such as `bun update <package>` or `bun add <package>@<version>`.
2. Separate patch/minor updates from major migrations.
3. Review direct dependency changes and all resulting transitive lockfile churn.
4. Verify whether candidate versions are compatible with Bun, SvelteKit, Vite, Wrangler, Playwright, and the documented Node baseline.
5. Treat audit output as triage input, not as proof of security or a reason to force major upgrades.
6. Record when a package is deferred, blocked, or intentionally unchanged.

### Checklist

- [ ] Confirm the update is Bun-managed and does not introduce `package-lock.json`.
- [ ] Inspect the current direct dependencies, devDependencies, peerDependencies, optionalDependencies, engines, overrides, and `packageManager`.
- [ ] Use read-only npm metadata only for investigation.
- [ ] Review current and candidate release notes for major or compatibility-sensitive packages.
- [ ] Review `bun.lock` churn for unexpected packages, scripts, registries, or native binaries.
- [ ] Capture the package update classification and the reason for any deferment.
- [ ] Preserve the Playwright skip baseline unless a separate behavioral change is approved.
- [ ] Verify a frozen-lockfile install after the update.

### Pitfalls

- NEVER run `npm install` or `npm update` for repository changes because that can create `package-lock.json` and undermine Bun authority.
- NEVER upgrade Node.js implicitly just to satisfy an optional tool or a package candidate.
- NEVER force dependency overrides merely to make an audit report zero findings.
- NEVER accept a broad `bun update` without reviewing every direct and transitive change.
- NEVER treat a newer version as automatically safe just because it exists.

### Rollback guidance

- Revert only the dependency patch files for the affected group.
- Restore the previous `package.json` and `bun.lock` state.
- Re-run `bun install --frozen-lockfile`.
- Re-run the smallest relevant verification set.

### Minimum verification

```bash
bun install --frozen-lockfile
bun run check
bun run build
bun run test
git diff --check
```

Include `bun audit` review when security findings change and note advisory IDs, paths, severity, exposure, and deferment reasons.

## 10. Root `SKILL.md` changes

Update the root skill-loading table to add these routes:

- `Local dev tooling / browser automation → skills/local-tooling.md`
- `Dependency / lockfile / package update → skills/dependency-maintenance.md`

Preserve the existing schema, API, auth, backup/export, and Cloudflare skill entries. Do not duplicate the full contents of the new skills in the root file.

## 11. `AGENTS.md` changes

Update `AGENTS.md` in small, targeted places only:

- Add the two new skills to the repository structure or decision-memory guidance if that is the most natural fit.
- Update the agent workflow so future agents are told to load the local-tooling skill for Portless, agent-browser, dev-server, browser, or local-host tasks.
- Update the agent workflow so future agents are told to load the dependency-maintenance skill for dependency, package, Node/Bun/npm, lockfile, or audit tasks.
- Mention the new optional tooling guidance in the common-commands area only if a committed command actually changed.

Do not make Portless or agent-browser required prerequisites.

## 12. `PROJECT_CONTEXT.md` changes

Add a concise Agent Tooling note listing the two new skills:

- `skills/local-tooling.md` for local-host and browser-automation work
- `skills/dependency-maintenance.md` for Bun package and lockfile maintenance

Keep this short. Do not duplicate setup instructions already covered in `docs/SETUP.md`.

## 13. Security boundaries

The new skills must explicitly prohibit:

- Committing tokens, PINs, cookies, browser sessions, or authentication state
- Committing screenshots that contain sensitive data
- Committing browser profiles or downloaded binaries
- Storing machine-specific certificate paths
- Automating production accounts without explicit authorization
- Running unreviewed package lifecycle scripts
- Using forced dependency overrides without documented justification
- Changing the repository Node baseline as part of unrelated tooling work

The skills should also remind agents to keep browser artifacts disposable and to review local trust-store or host-file changes before making them.

## 14. Verification requirements

The eventual implementation should run:

```bash
bun run check
bun run build
bun run test
git diff --check
```

Also verify:

```bash
git diff --name-only
git diff -- SKILL.md AGENTS.md PROJECT_CONTEXT.md skills/
test ! -f package-lock.json
```

If the implementation adjusts executable commands, verify them against the current committed docs and skill files before committing.

## 15. Documentation impact

The implementation should update only the documentation that is directly affected:

- Root `SKILL.md`
- `AGENTS.md`
- `PROJECT_CONTEXT.md`
- The two new skill files under `skills/`

No source code, package dependencies, or lockfiles should change for this skill-update task.

## 16. Acceptance criteria

- Future agents can identify which skill to load for local-tooling work.
- Future agents can identify which skill to load for dependency work.
- Bun remains authoritative.
- Portless and agent-browser remain optional.
- Playwright remains the deterministic regression suite.
- Direct localhost development remains supported.
- No machine-specific paths or credentials are committed.
- Existing skill loading entries remain intact.
- The new skills follow `skills/SKILL_TEMPLATE.md`.
- The documentation does not claim unverified global tool availability.
- No source code, package dependencies, or lockfiles change.
- No export reconstruction work is included.

## 17. Rollback plan

If the skill updates need to be reverted:

- Remove the two new skill files.
- Restore the root `SKILL.md`, `AGENTS.md`, and `PROJECT_CONTEXT.md` entries.
- Keep the application code, docs, and dependency state untouched.

Rollback should not disturb commit `4eec33e` or the rescue commit `7458a1f`.

## 18. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| New skills drift from committed repo behavior | Base the skill text on `4eec33e`, `README.md`, `docs/SETUP.md`, and the current root docs only. |
| A broad skill encourages overreach | Keep one skill for local tooling and one for dependency maintenance. |
| Skill guidance reintroduces optional-tool requirements | State that Portless and agent-browser remain optional global tools with localhost fallback. |
| Dependency guidance encourages npm migration | State Bun and `bun.lock` authority explicitly and prohibit `package-lock.json`. |
| Agents commit machine-local state | Include a hard security boundary against credentials, profiles, screenshots, binaries, and certificates. |
| Future agents over-apply audit findings | Require advisory IDs, paths, severity, exposure, reachability, and deferment reasoning. |

## 19. Open questions

1. Should the new skills include short examples of `portless alias` and `agent-browser snapshot`, or keep examples minimal and rely on `docs/SETUP.md`?
2. Should the dependency-maintenance skill explicitly mention the current deferred Wrangler/Node compatibility issue, or keep that as a general rule about explicit Node-baseline decisions?
3. Should `AGENTS.md` mention the rescue branch for the preserved export prompt helpers, or keep that outside committed guidance?
4. Should the root `SKILL.md` route only to the new skills, or also add a brief note that these are optional-workstation concerns rather than required project setup?
5. Should either new skill reference the audit exception list from `specs/portless-agent-browser-local-tooling.md`, or should that remain in the spec only?
