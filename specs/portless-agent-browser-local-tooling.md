# Portless, agent-browser, and Controlled Dependency Maintenance

Status: Implemented with verification exceptions

Date: 2026-06-22

Classification: Documentation-only specification

## 1. Summary

Add optional Portless named-host access and optional agent-browser automation without making either tool a prerequisite for contributors. Before the optional tooling patch, perform a narrowly scoped dependency-maintenance pass through Bun because the current lockfile contains actionable Svelte, SvelteKit, and local-tooling advisories.

Implementation was confirmed on 2026-06-22. A Node.js baseline migration, Wrangler update, Bun-to-npm migration, and global npm CLI update remain unauthorized.

## 2. Problem statement

The project has a deterministic local Cloudflare Pages and D1 workflow at `http://localhost:3000`, but agents benefit from a stable named host and a browser CLI with snapshot and interaction commands. The integration must not replace the existing launcher, bypass Wrangler/D1, change production behavior, or make optional agent tooling part of the application dependency graph.

The dependency review must also distinguish ordinary npm-registry package maintenance from changing npm itself, changing Node.js, or replacing Bun with npm.

## 3. Goals

- Provide an optional stable `.localhost` name for the existing Wrangler server.
- Preserve `./start-dev.sh` and direct `http://localhost:3000` as supported workflows.
- Document an optional agent-browser workflow for snapshot, interaction, screenshot, and shutdown.
- Keep Bun 1.3.14 authoritative for project installs, scripts, tests, and `bun.lock`.
- Remediate compatible, material dependency advisories with targeted updates.
- Keep dependency changes reviewable and separate from optional tooling integration.
- Preserve Cloudflare Pages, Wrangler, D1, SvelteKit, Playwright, API, database, export, and authentication behavior.

## 4. Non-goals

- Migrating the repository from Bun to npm.
- Creating or committing `package-lock.json`.
- Updating Node.js or the global npm CLI as an implicit setup step.
- Replacing Wrangler, `start-dev.sh`, Playwright, or the existing local D1 state.
- Adding Portless or agent-browser to production or Cloudflare deployment paths.
- Combining unrelated major framework migrations with this feature.
- Changing database schemas, APIs, exports, authentication, or production behavior.

## 5. Terminology

1. **Project package update**: changing a package published through the npm registry in `package.json` and/or its resolution in `bun.lock`, using Bun. This is required by the dependency-maintenance portion of the feature.
2. **Global npm CLI update**: changing the `npm` executable installed with or alongside Node.js. This is not required.
3. **Node.js update**: changing the repository's supported Node.js baseline or a developer's selected Node.js installation. This is not authorized by this specification.
4. **Bun-to-npm migration**: replacing Bun commands or `bun.lock` with npm commands or `package-lock.json`. This is explicitly out of scope.

## 6. Current repository state

- `packageManager` is `bun@1.3.14`.
- The current machine reports Bun `1.3.14`, Node.js `v24.13.0`, and npm `11.6.2`.
- Repository documentation states Node.js `20.19+ or 22.12+` for Vite/Wrangler tooling.
- `start-dev.sh` builds the SvelteKit Cloudflare output, verifies local D1, and serves Wrangler on fixed port `3000` with persistent state under `wrangler-state`.
- Playwright builds and serves a separate local Wrangler instance at `http://127.0.0.1:4173`.
- No `.npmrc`, `.bunfig.toml`, `.nvmrc`, `.node-version`, `.tool-versions`, Volta configuration, Dependabot configuration, Renovate configuration, or repository CI workflow is present.
- Deployment is documented as manual Wrangler Pages deployment or Cloudflare Pages Git integration; the active path must be confirmed before release.
- `peerDependencies`, `optionalDependencies`, `engines`, and `overrides` are absent from `package.json`.

## 7. Constraints and invariants

- Bun remains the package manager and script runner.
- `bun.lock` remains the only authoritative project lockfile.
- Optional tools must not be required to install dependencies, build, test, develop, or deploy.
- Existing direct-localhost behavior remains available and documented.
- Portless must route to the existing Wrangler process; it must not become a second application server or a D1 substitute.
- Agent-browser must use disposable sessions by default and must not persist credentials or private roster data.
- The Playwright skip baseline must not change.
- Verification evidence is recorded after implementation; failed checks remain explicit exceptions rather than being treated as passed.

## 8. Recommended Portless integration

Use Portless `0.14.0` as an optional, globally installed local tool under a separate Node.js 24 toolchain. Do not add it to `package.json` or `bun.lock`.

Keep `./start-dev.sh up` responsible for building, D1 verification, startup, and shutdown. Register the already-running fixed port with Portless:

```bash
portless alias gbf-account-manager 3000
```

The expected named URL is `https://gbf-account-manager.localhost`. This static alias is preferred over wrapping `start-dev.sh` with `portless run` because the launcher owns a fixed port, performs health checks against that port, prints direct and LAN URLs, and manages Wrangler processes itself.

Portless is pre-1.0, can modify the local trust store, can bind privileged ports, and may prompt for elevated privileges. Installation and trust setup must therefore remain explicit and optional. The reviewed source is the [Portless README](https://github.com/vercel-labs/portless), and the npm package metadata requires Node.js `>=24`.

## 9. Portless lifecycle

Document these optional operations without executing them automatically:

```bash
# Under a separately selected Node.js 24 toolchain; no sudo.
npm install -g portless@0.14.0

./start-dev.sh up
portless alias gbf-account-manager 3000
portless list

portless alias --remove gbf-account-manager
portless proxy stop
```

`portless trust`, service installation, `/etc/hosts` changes, LAN mode, Tailscale, Funnel, and ngrok are excluded from the initial integration. If HTTPS trust is not approved, testing may use Portless's documented non-TLS/custom-port mode in a later, explicit setup step.

## 10. Direct-localhost fallback

The following remain first-class and must work without Portless:

```bash
./start-dev.sh up
curl http://localhost:3000
./start-dev.sh down
```

No existing `dev`, `start`, Playwright, health-check, or D1 command may be rewritten to require a `.localhost` hostname. `BASE_URL` may point at the named host for an explicit test run, but defaults stay unchanged.

## 11. Recommended agent-browser integration

Use agent-browser `0.29.1` as an optional, globally installed local tool under the same separate Node.js 24 toolchain. Do not add it to `package.json` or `bun.lock`.

The package has a `postinstall` script that downloads a platform-specific native Rust executable. `agent-browser install` may additionally download Chrome for Testing. These downloads must be disclosed before installation, and checksums/package sources must be reviewed where the installer exposes them. The reviewed source is the [agent-browser README](https://github.com/vercel-labs/agent-browser) and its [installation guide](https://www.mintlify.com/vercel-labs/agent-browser/installation).

The optional setup is:

```bash
# Under a separately selected Node.js 24 toolchain; no sudo.
npm install -g agent-browser@0.29.1
agent-browser install
```

Do not use `npx`, `bunx`, or an unpinned `latest` invocation as the committed workflow. Do not add an agent-browser skill or generated browser artifacts to the repository in the initial patch.

## 12. agent-browser workflow

With the local stack and Portless alias running, the verification flow is:

```bash
agent-browser open https://gbf-account-manager.localhost
agent-browser snapshot -i
agent-browser screenshot /tmp/gbf-account-manager-agent-browser.png
agent-browser close
```

Interaction verification must use a non-destructive public or disposable local test flow. If authentication is needed, use local test credentials generated for the test and do not save profiles, cookies, tokens, PINs, exports, or roster data. Re-snapshot after navigation before using element references.

## 13. Browser and artifact policy

- Screenshots default to `/tmp` or another ignored location.
- Do not commit screenshots, browser profiles, session state, encryption keys, reports, or downloaded browser binaries.
- Do not use persistent profiles or `auth save` for this repository's verification.
- Always run `agent-browser close`; use `close --all` only when it will not disrupt unrelated sessions.
- Treat the local debugging endpoint as privileged: any local process may control a browser exposed through CDP.

## 14. WSL and permissions policy

- Install global optional tools through a user-owned Node version-manager prefix where possible.
- Do not document `sudo npm install -g ...` as the default.
- A Node 24 toolchain selected for Portless/agent-browser must not silently replace the repository's Node baseline.
- Multiple Node installations have separate global package locations; documentation must show how to verify the active `node`, `npm`, `portless`, and `agent-browser` paths.
- Portless CA trust, privileged-port binding, service installation, and host-file edits require explicit user approval and a documented cleanup path.

## 15. Proposed implementation files

The smallest optional-tooling patch should change documentation only:

- `README.md`: optional named-host and direct fallback instructions.
- `docs/SETUP.md`: Node 24 optional-tool toolchain, global installs, downloads, cleanup, and WSL notes.
- `AGENTS.md`: optional agent-browser command sequence and non-persistence rules, only if approved.
- `specs/portless-agent-browser-local-tooling.md`: implementation decisions and final evidence.

The prerequisite dependency patches may change only `package.json`, `bun.lock`, and the dependency/toolchain documentation directly affected by resolved versions. No source or test file change is expected unless verification exposes a compatibility issue.

## 16. Behavior and contract impact

No production runtime behavior, database shape, API response, export format, authentication contract, route behavior, or deployment binding is intentionally changed. Dependency updates must be rejected or split into a separate migration if they require such changes.

## 17. Delivery strategy

Do not combine all work in one patch. The smallest reviewable sequence is:

1. A prerequisite Svelte/SvelteKit security patch.
2. A Cloudflare local-tooling security patch, gated by the Node baseline decision.
3. Optional low-risk maintenance groups, each independently reviewable.
4. A documentation-only Portless and agent-browser integration patch.

This ordering keeps security remediation independent from optional tooling and makes rollback attributable.

## 18. Node.js compatibility decision

### Evaluated approaches

| Approach | Finding | Decision |
| --- | --- | --- |
| Keep the repository baseline and run optional tools through separate Node 24 | Portless `0.14.0` and agent-browser `0.29.1` declare Node `>=24`; separate global tooling does not require changing Bun project dependencies. | **Recommended.** |
| Defer Portless while updating compatible dependencies | Safe fallback if separate Node 24 selection or trust-store changes are not approved. | Acceptable fallback; do not block dependency remediation. |
| Upgrade repository Node baseline | Requires a separate review of Bun, Vite, Wrangler, Cloudflare, Playwright, CI/deploy, WSL, and docs. | Deferred pending explicit approval. |
| Select an older Portless release | No supported older release has been established as secure and compatible with the documented baseline. | Rejected unless upstream documentation and security evidence later justify it. |

### Decision

Use a separate Node.js 24 toolchain for Portless and agent-browser. Do not change `package.json` engines, version-manager files, CI, or repository Node documentation as part of optional tooling integration.

There is an existing baseline inconsistency that must not be hidden: repository docs permit Node `20.19+`, while installed Wrangler `4.100.0` declares Node `>=22.0.0`. Wrangler `4.103.0` has the same Node floor. Therefore:

- Svelte/SvelteKit remediation can proceed independently.
- The Wrangler update group is blocked until the project either explicitly adopts Node `>=22` for Wrangler workflows or separately selects and validates a Node-20-compatible Wrangler line.
- Updating to Node 24 is not required for the application; it is only required for the optional global tools selected here.

Vite `8.0.16` officially supports `^20.19.0 || >=22.12.0`; this does not override Wrangler's stricter current package metadata.

## 19. Current dependency inventory

Versions below use `declared range -> resolved version` for direct packages. Candidates are reviewed versions, not an instruction to install every available release.

| Package | Current version | Candidate version | Update type | Direct or transitive | Compatibility evidence | Risk | Decision |
| ------- | --------------- | ----------------- | ----------- | -------------------- | ---------------------- | ---- | -------- |
| `@sveltejs/kit` | `^2.0.0 -> 2.59.1` | `2.66.0` | Minor | Direct dev | Candidate peers accept Svelte 5, Vite 8, plugin 7, and TypeScript 6; advisory is patched from 2.60.1. | Medium | Update in prerequisite security patch. |
| `svelte` | `^5.0.0 -> 5.55.5` | `5.56.3` | Minor | Direct dev/runtime framework | Candidate supports Node >=18; advisories are patched from 5.55.7. No `hydratable`, `query.batch`, or `<svelte:element>` usage was found. | Medium | Update with SvelteKit and run SSR/E2E verification. |
| `vite` | `8.0.16` | `8.0.16` | None | Direct dev | Current latest and supports Node `^20.19.0 || >=22.12.0`. | Low | Keep pinned. |
| `@sveltejs/adapter-cloudflare` | `^7.2.8 -> 7.2.8` | `7.2.9` | Patch | Direct dev | Candidate peers accept SvelteKit 2 and Wrangler 4. | Low | Update with SvelteKit to keep adapter patch-current. |
| `@sveltejs/vite-plugin-svelte` | `^7.1.2 -> 7.1.2` | `7.1.2` | None | Direct dev | Registry latest equals current; peers accept Svelte `^5.46.4` and Vite 8. | Low | Keep. |
| `wrangler` | `^4.100.0 -> 4.100.0` | `4.103.0` | Minor | Direct dev | Candidate Miniflare resolves patched `undici 7.28.0` and `ws 8.21.0`; both current and candidate require Node >=22. | Medium | Separate Cloudflare patch; blocked on Node-baseline decision. |
| `@cloudflare/workers-types` | `^4.20260601.1 -> 4.20260601.1` | `4.20260621.1` | Calendar minor | Direct dev | Candidate satisfies Wrangler 4.103 peer range `^4.20260617.1`. | Medium | Update with Wrangler only. |
| `drizzle-orm` | `^0.45.2 -> 0.45.2` | `0.45.2` | None | Direct runtime | Registry latest equals current; D1 and Bun SQLite imports are used. | Low | Keep. |
| `drizzle-kit` | `^0.31.10 -> 0.31.10` | `0.31.10` | None | Direct dev | Registry latest equals current. It retains transitive `esbuild 0.18.20`. | Medium | Keep; track upstream remediation, do not force an override. |
| `typescript` | `6.0.3` | `6.0.3` | None | Transitive | SvelteKit peer range accepts TypeScript 6; no direct declaration exists. | Low | Keep transitive; do not add solely for version control. |
| `tailwindcss` | `^4.3.0 -> 4.3.0` | `4.3.1` | Patch | Direct dev/build | Same major; used through `@tailwindcss/vite` and CSS import. | Low | Optional build-tool patch, separate from security patch. |
| `@tailwindcss/postcss` | `^4.3.0 -> 4.3.0` | `4.3.1` | Patch | Direct dev/build | Same release line as Tailwind; update in lockstep. | Low | Optional coordinated Tailwind patch. |
| `@tailwindcss/vite` | `^4.3.0 -> 4.3.0` | `4.3.1` | Patch | Direct dev/build | Candidate peers accept Vite 8; update in lockstep with Tailwind. | Low | Optional coordinated Tailwind patch. |
| `daisyui` | `^5.5.19 -> 5.5.19` | `5.5.23` | Patch | Direct dev/build | Same major; repository uses the Tailwind plugin and semantic classes. | Low/Medium | Optional UI-tooling patch with visual smoke checks. |
| `@playwright/test` | `^1.60.0 -> 1.60.0` | `1.60.0` | None | Direct dev/test | Its exact dependency is `playwright 1.60.0`. | Low | Keep; align separate `playwright` declaration to 1.60.0. |
| `playwright` | `^1.59.1 -> 1.59.1` | `1.60.0` | Minor | Direct dev/test | Aligns CLI/browser core with `@playwright/test 1.60.0`; Node >=18. | Medium | Update in testing-only patch; do not jump to 1.61.0 in this feature. |
| `@types/bun` | `^1.3.6 -> 1.3.13` | `1.3.14` | Patch | Direct dev | Matches package manager Bun 1.3.14 and pulls `bun-types 1.3.14`. | Low | Optional build/types patch. |
| `bun-types` | `1.3.13` | `1.3.14` | Patch | Transitive via `@types/bun` | Exact dependency of `@types/bun 1.3.14`. | Low | Accept only as explained transitive change. |
| `@types/node` | `^24.0.0 -> 24.12.3` | `24.12.4` | Patch | Direct dev | Stays on the declared Node 24 type major; registry major 26 is unrelated to the selected runtime types. | Low | Optional types patch; defer major 26. |
| `svelte-check` | `^4.0.0 -> 4.4.8` | `4.6.0` | Minor | Direct dev/check | Candidate accepts Svelte 5 and TypeScript >=5. | Low/Medium | Optional build/check patch, separate from security remediation. |
| `valibot` | Removed | Transitive only | Cleanup | No active application imports remain; Alchemy tooling retains its own compatible transitive copy. | Low | Keep out of the application dependency graph; standardize active schemas on Zod. |
| `bcryptjs` | `^3.0.3 -> 3.0.3` | `3.0.3` | None | Direct runtime authentication | Registry latest equals current. | High impact/low update risk | Keep; no auth change. |
| `postcss` | `^8.5.14 -> 8.5.14` | `8.5.15` | Patch | Direct dev/build | Same major and broad Node support. | Low | Optional build-tool patch. |
| `autoprefixer` | `^10.5.0 -> 10.5.0` | `10.5.0` | None | Direct dev/build | Registry latest equals current and peers with PostCSS 8. | Low | Keep. |
| `rollup-plugin-visualizer` | `^7.0.1 -> 7.0.1` | `7.0.1` | None | Direct dev/build | Registry latest equals current; package requires Node >=22. | Low | Keep; include in Node-baseline review. |
| `vite-plugin-inspect` | `^11.4.1 -> 11.4.1` | `11.4.1` | None | Direct dev/build | Registry latest equals current and peers with Vite 8. | Low | Keep. |
| Portless | Not installed in project | `0.14.0` global only | New optional tool | Neither | Official metadata requires Node >=24; README recommends global install and documents static aliases. | High local privilege/trust risk | Do not add to project; optional pinned global install. |
| agent-browser | Not installed in project | `0.29.1` global only | New optional tool | Neither | Official package requires Node >=24 and has native-binary postinstall; Chrome for Testing is an additional download. | High supply-chain/browser-control risk | Do not add to project; optional pinned global install. |

The table covers every current direct dependency and development dependency plus the required transitive TypeScript and Bun type packages. No direct major update is required by this specification.

## 20. Package update classification

### Required security updates

- Svelte `5.55.5 -> 5.56.3`.
- SvelteKit `2.59.1 -> 2.66.0`.
- Cloudflare adapter `7.2.8 -> 7.2.9` as a coordinated patch.
- Wrangler `4.100.0 -> 4.103.0` and workers types update after the Node baseline blocker is resolved.

### Optional compatible maintenance

- `playwright 1.59.1 -> 1.60.0` to align with `@playwright/test 1.60.0`.
- `@types/bun 1.3.13 -> 1.3.14` and transitive `bun-types` alignment.
- `@types/node 24.12.3 -> 24.12.4` and `svelte-check 4.4.8 -> 4.6.0`.
- Tailwind and both Tailwind adapters `4.3.0 -> 4.3.1`, DaisyUI `5.5.19 -> 5.5.23`, PostCSS `8.5.14 -> 8.5.15`.
- Active application validation is standardized on the direct Zod dependency; Valibot is retained only when required transitively by tooling.

### Deferred or blocked

- Playwright `1.61.0`: newer, but not needed to fix the current version mismatch and would add browser-binary churn.
- `@types/node` major 26: does not describe the selected Node 24 environment.
- Any major SvelteKit, Svelte, Vite, Wrangler, Drizzle, Tailwind, DaisyUI, or Playwright migration: unrelated and unsupported by feature need.
- Drizzle Kit transitive esbuild remediation: no newer Drizzle Kit release exists; do not impose an unverified override.
- Portless/agent-browser as project dependencies: global optional tools are safer for this repository's contracts and keep contributors unblocked.

## 21. Compatibility and migration findings

No proposed direct update is a major version change. Therefore no major migration is included.

- Svelte/SvelteKit: package metadata confirms the candidate set remains compatible with Svelte 5, Vite 8, plugin 7, and TypeScript 6. Search found no use of `query.batch`, `hydratable`, or `<svelte:element>`. SSR and general spread-attribute behavior still require full build and E2E verification because the app uses Svelte SSR.
- Adapter: 7.2.9 retains peers `@sveltejs/kit ^2.0.0` and `wrangler ^4.0.0`; no adapter configuration migration is indicated.
- Wrangler: 4.103.0 is same-major but changes Miniflare, workerd, undici, ws, and esbuild. Local Pages startup, D1 persistence, migration commands, and Playwright web server must be tested. Its Node >=22 engine is the blocking compatibility fact.
- Drizzle: no direct update is available. Existing D1, Bun SQLite, schema generation, and migration APIs remain untouched.
- Tailwind/DaisyUI: patch-only candidates, but generated CSS and both themes require smoke review.
- Playwright: `@playwright/test 1.60.0` already resolves Playwright 1.60 internally while the project separately declares 1.59.1. Aligning to 1.60.0 removes duplicate-version ambiguity; do not alter skip logic.
- Portless: use a static alias so it does not inject a random `PORT` or alter `start-dev.sh` ownership.
- agent-browser: the native daemon does not replace Playwright. It is an optional agent verification layer only.

If implementation discovers a removed API, configuration rewrite, test-baseline change, or public behavior change, stop and create a separate migration specification.

### Evidence sources reviewed

- Current npm registry manifests, engine constraints, peers, dependency graphs, lifecycle scripts, publication dates, and distribution integrity metadata for every inventoried candidate.
- Official [Svelte releases](https://github.com/sveltejs/svelte/releases), [SvelteKit/adapter releases](https://github.com/sveltejs/kit/releases), and the reviewed GitHub advisories listed in Section 25.
- Official [Cloudflare Workers SDK releases](https://github.com/cloudflare/workers-sdk/releases) and package metadata for Wrangler, Miniflare, workerd, workers types, undici, and ws.
- Official [Playwright release notes](https://playwright.dev/docs/release-notes), [Tailwind releases](https://github.com/tailwindlabs/tailwindcss/releases), [DaisyUI releases](https://github.com/saadeghi/daisyui/releases), and [Drizzle ORM releases](https://github.com/drizzle-team/drizzle-orm/releases).
- Official [Bun package-manager documentation](https://bun.sh/docs/pm), including `outdated`, `update`, `audit`, `pm ls`, lifecycle trust, and frozen-lockfile behavior.
- Official Node distribution metadata for Node 20.19.0, 22.12.0, and 24.13.0 and their bundled npm versions.

No major candidate is proposed. If a future group introduces a major version, its official migration guide and release notes must be reviewed against repository source usage before that group is specified.

## 22. npm CLI update decision

### npm CLI update decision

- Current npm CLI: `11.6.2` under local Node.js `v24.13.0`.
- Node.js `v20.19.0` was released with npm `10.8.2` according to the official [Node archive](https://nodejs.org/download/release/v20.19.0/).
- Node.js `v22.12.0` was released with npm `10.9.0` according to the official [Node archive](https://nodejs.org/download/release/v22.12.0/).
- Node.js `v24.13.0` was released with npm `11.6.2` according to the official [Node archive](https://nodejs.org/download/release/v24.13.0/).
- No Portless or agent-browser requirement demands an npm CLI newer than the npm bundled with the selected Node 24 toolchain.
- Updating npm globally is therefore unnecessary and deferred.
- A global npm update would not directly alter Bun's resolution or `bun.lock`, but it could change global package installation behavior and affect a different Node installation's prefix. That is unnecessary risk.

If npm is accidentally changed under a user-owned Node 24 installation, recover by reselecting/reinstalling Node `24.13.0` through the active version manager or, if appropriate for that same installation, running `npm install -g npm@11.6.2`. Do not use `sudo`; for distro-managed Node, reinstall through the distro or version manager rather than overwriting system files.

## 23. Recommended dependency update groups

### Group A: prerequisite runtime/framework security

- `svelte@5.56.3`
- `@sveltejs/kit@2.66.0`
- `@sveltejs/adapter-cloudflare@7.2.9`
- Expected transitive movement includes `devalue >=5.8.1` and related Svelte parser packages.

Deliver this before Portless/agent-browser documentation.

### Group B: Cloudflare local tooling security

- `wrangler@4.103.0`
- `@cloudflare/workers-types@4.20260621.1`
- Expected transitive movement includes Miniflare/workerd, `undici 7.28.0`, `ws 8.21.0`, and Wrangler's esbuild.

Deliver separately after explicit Node baseline resolution.

### Group C: testing alignment

- `playwright@1.60.0`; keep `@playwright/test@1.60.0`.
- Review browser binary/cache changes and preserve test skip counts.

### Group D: low-risk build and UI maintenance

- `@types/bun@1.3.14`
- `@types/node@24.12.4`
- `svelte-check@4.6.0`
- `tailwindcss@4.3.1`
- `@tailwindcss/postcss@4.3.1`
- `@tailwindcss/vite@4.3.1`
- `daisyui@5.5.23`
- `postcss@8.5.15`

### Group E: runtime validation maintenance

- Active application validation uses Zod. Valibot is not a direct application dependency; transitive copies required by tooling remain lockfile-managed.
- Keep `bcryptjs` and Drizzle unchanged.

### Group F: optional agent tooling

- No project packages.
- Documentation for pinned global Portless `0.14.0` and agent-browser `0.29.1` under Node 24.

Groups C-E are optional and should not delay Groups A or B. Each group may be omitted if its lockfile diff is disproportionate or verification fails.

## 24. Lockfile and package-manager policy

- Use Bun-compatible commands for repository changes.
- Never run `npm install` or `npm update` in the repository.
- Never create or commit `package-lock.json` or replace `bun.lock`.
- Never commit `node_modules`.
- Do not run blanket `bun update` by default.
- Do not use `latest` in committed declarations or implementation commands.
- Preserve existing range style unless an explicit pin is justified; Vite remains pinned at `8.0.16`.
- Pin any optional project tooling if a later decision adds it, but the current decision is global-only.
- Review `git diff -- package.json bun.lock` after every group.
- Attribute every direct change and explain transitive additions, removals, version changes, source URLs, and integrity changes.
- Reject unexpected registries, git dependencies, tarball hosts, lifecycle scripts, native binaries, or unrelated lockfile churn.

### Verified command matrix

Read-only investigation:

```bash
bun --version
node --version
npm --version
bun outdated
bun pm ls
bun pm ls --all
bun pm untrusted
bun audit
npm view <package>@<version> version engines peerDependencies dependencies scripts dist
```

`npm outdated` may be used only as a read-only comparison and must not be treated as authoritative over Bun. Package metadata queries must not write repository files.

Narrow implementation examples, one reviewed group at a time:

```bash
bun update svelte@5.56.3
bun update @sveltejs/kit@2.66.0
bun update @sveltejs/adapter-cloudflare@7.2.9
bun update wrangler@4.103.0
bun update @cloudflare/workers-types@4.20260621.1
bun update playwright@1.60.0
bun update @types/bun@1.3.14
bun update @types/node@24.12.4
bun update svelte-check@4.6.0
bun update tailwindcss@4.3.1
bun update @tailwindcss/postcss@4.3.1
bun update @tailwindcss/vite@4.3.1
bun update daisyui@5.5.23
bun update postcss@8.5.15
```

`bun add -d <package>@<reviewed-version>` or `bun add <package>@<reviewed-version>` is appropriate when adding or deliberately changing a direct declaration. After each command, verify the saved range and resolved version. A full `bun update` is not recommended; if evaluated, every resulting direct and transitive change must be reviewed before retaining it.

## 25. Dependency security review

`bun audit` on the current lockfile reported 11 findings: 4 high, 3 moderate, and 4 low. An audit result is evidence to investigate, not proof that the application is secure or insecure as a whole.

### Material findings

- Direct Svelte `5.55.5` and direct SvelteKit `2.59.1` were updated in this patch, so those advisories are no longer expected in the current lockfile. Keep this section as the pre-update rationale only; do not rely on it for current audit status.
- Current remaining advisories are transitive and development/tooling oriented: `wrangler › miniflare › undici` covers the TLS validation bypass, cache disclosure, Set-Cookie injection, WebSocket DoS, cross-origin routing, response queue poisoning, and SameSite downgrade advisories; `wrangler › miniflare › ws` covers the fragment-based memory-exhaustion DoS; `drizzle-kit › esbuild` and `vite › tsx › esbuild` cover the development-server request/read vulnerability; `wrangler › miniflare › youch › cookie` and `@sveltejs/kit › cookie` cover the cookie-name/path/domain bounds advisory. The runtime reachability is limited to local tooling or development server surfaces, but the findings are still material because they process untrusted local traffic and browser-originated requests.
- Drizzle Kit retains transitive `esbuild 0.18.20`; the advisory concerns development-server exposure/file access rather than application runtime. The repo does not use Drizzle Kit as a network dev server. With no newer Drizzle Kit release available, record this as development-only and not currently reachable; do not force a major or override merely to produce a zero count.

### New-tool supply-chain review

- Portless is pre-1.0 and can install a CA, edit hosts state, bind privileged ports, and install a service. Initial scope excludes automatic trust/service/host changes.
- agent-browser runs a postinstall downloader for a native executable and can download Chrome for Testing. It controls a browser and may expose local CDP. Installation must be pinned, explicit, and user-scoped.
- Before installation, inspect package provenance, integrity, scripts, platform binary URL selection, and upstream release notes. After installation, verify executable paths and do not trust additional scripts automatically.
- Review `bun pm untrusted` and lockfile package sources after project dependency changes. The current command reported zero untrusted dependency scripts, but that does not cover globally installed optional tools.

Do not use forced major updates, unverified overrides, or blanket update commands solely to make `bun audit` print zero findings.

## 26. Rollout plan

1. Confirm this specification and resolve whether Wrangler workflows formally require Node >=22.
2. Create Group A dependency-only patch using targeted Bun commands.
3. Review exact direct and transitive lockfile changes, advisories, package sources, and lifecycle scripts.
4. Run Group A verification and merge/release independently if approved.
5. Create Group B Cloudflare tooling patch only after the Node decision; verify Pages, D1, Wrangler, and deployment build behavior.
6. Apply Groups C-E separately only where their review value exceeds their churn.
7. Create Group F documentation-only optional tooling patch.
8. On an opted-in workstation, select Node 24, verify npm, install pinned global tools without sudo, disclose downloads/privilege prompts, and perform named-host/browser verification.
9. Reverify direct localhost fallback and clean shutdown.

No phase may silently proceed to the next if its diff or verification exposes unrelated behavior changes.

## 27. Rollback plan

- Dependency group: revert only that group's `package.json` and `bun.lock` changes, then run `bun install --frozen-lockfile` against the restored lockfile and repeat relevant verification.
- Do not manually edit transitive lockfile entries.
- Portless route: `portless alias --remove gbf-account-manager`, then `portless proxy stop`.
- Portless full cleanup, only if explicitly desired: use upstream `portless clean` and review its CA/hosts/service effects before confirmation.
- Global Portless removal under the same Node 24 installation: `npm uninstall -g portless`.
- agent-browser shutdown: `agent-browser close`; remove downloaded browser state according to upstream documentation if full cleanup is requested.
- Global agent-browser removal under the same Node 24 installation: `npm uninstall -g agent-browser`.
- npm CLI recovery: reselect/reinstall the intended Node toolchain; for local Node 24.13.0, npm `11.6.2` is the bundled reference version.
- Node baseline: no rollback is needed because this specification does not change it.

## 28. Documentation impact

- `README.md` must preserve Bun-first setup and add optional named-host/browser tooling after the standard localhost workflow.
- `docs/SETUP.md` must explain separate Node 24 selection, pinned global versions, WSL/user-prefix handling, downloads, privilege prompts, cleanup, and fallback.
- `AGENTS.md`, if updated, must state that agent-browser is optional and never required for contributor verification.
- `PROJECT_CONTEXT.md` and existing Node statements need a separate consistency correction only after the Wrangler Node-baseline decision.
- `docs/CHANGELOG.md` should record each implemented dependency group and optional tooling documentation patch without implying production feature changes.
- No API, architecture, UI, schema, backup, or export documentation should change unless implementation unexpectedly changes behavior, in which case this scope must stop.

## 29. Acceptance criteria

- [ ] Bun remains the repository package manager and script runner.
- [ ] `packageManager` remains `bun@1.3.14` unless separately approved.
- [ ] `bun.lock` remains authoritative.
- [ ] No `package-lock.json` is created or committed.
- [ ] No `node_modules` content is committed.
- [ ] Every changed direct dependency is listed with old and new declared/resolved versions.
- [ ] Direct updates are separated from explained transitive lockfile changes.
- [ ] Major dependency updates are justified with migration evidence or deferred; none are silently included.
- [ ] Portless's Node requirement is handled through an explicit separate Node 24 toolchain, not an undocumented repository upgrade.
- [ ] The existing Wrangler Node >=22 versus documented Node 20 baseline conflict is resolved explicitly before Group B.
- [ ] The global npm CLI is unchanged unless a new verified requirement is approved.
- [ ] Existing development, build, unit/integration test, Playwright, Wrangler, D1, and deployment workflows continue to work.
- [ ] Existing Playwright behavior and skip baseline remain unchanged.
- [ ] Dependency updates do not change database, API, export, authentication, or production behavior.
- [ ] Lockfile changes are reviewed for unexpected packages, lifecycle scripts, integrity changes, and package sources.
- [ ] Contributors can install, build, test, develop, and deploy without Portless or agent-browser.
- [ ] `http://localhost:3000` remains a supported fallback.
- [ ] Named-host verification reaches the same Wrangler/D1 application instance.
- [ ] agent-browser completes snapshot, interaction, screenshot, and clean shutdown without persisting private data.

## 30. Verification plan

These commands are eventual implementation checks. None is claimed as passed by this specification.

### Dependency and reproducibility

```bash
bun install --frozen-lockfile
bun pm ls
bun pm untrusted
bun audit
bun run check
bun run build
bun run test
git diff --check
git diff -- package.json bun.lock
```

Perform a clean-install verification without an existing `node_modules` directory when practical, using a reversible move or disposable checkout and `bun install --frozen-lockfile`. Do not delete user state casually.

### Local stack, D1, and E2E

```bash
./start-dev.sh up
./start-dev.sh status
bun run db:migrate:local
bun run test:e2e
./start-dev.sh down
```

Verify Wrangler local startup, the `DB` binding, persisted D1 state, and the existing Playwright skip count. Confirm the active deployment path and run its non-production build validation; do not deploy merely to verify this feature.

### Portless and agent-browser

```bash
node --version
npm --version
portless --version
agent-browser --version
portless alias gbf-account-manager 3000
portless list
agent-browser open https://gbf-account-manager.localhost
agent-browser snapshot -i
agent-browser screenshot /tmp/gbf-account-manager-agent-browser.png
agent-browser close
curl http://localhost:3000
portless alias --remove gbf-account-manager
portless proxy stop
```

The interaction step must exercise a harmless control and re-snapshot after the resulting page change. Verify both named-host and direct-localhost access before shutdown.

## 31. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Portless requires Node 24 and local trust/privilege changes | Separate Node 24 toolchain; global optional install; no automatic trust, service, or host changes. |
| Wrangler already conflicts with documented Node 20 support | Gate Wrangler patch and require explicit baseline decision. |
| Security updates introduce SSR regressions | Isolate Svelte/SvelteKit patch and run check, build, unit, E2E, and public/auth route smoke checks. |
| Wrangler update changes local D1 or Pages behavior | Separate Cloudflare patch with local startup, migration, persistence, and Playwright verification. |
| Lockfile churn hides unrelated updates | One group at a time; targeted commands; inspect every direct/transitive diff. |
| agent-browser downloads native/browser executables | Pin version, inspect scripts/provenance, disclose downloads, keep global and optional. |
| Browser automation leaks tokens or roster data | Disposable local sessions, no saved profiles/auth, `/tmp` screenshots, clean close. |
| Playwright update changes browser behavior or skip counts | Align only to 1.60.0; review browser cache; preserve skip baseline. |
| Audit output drives unsafe forced upgrades | Classify reachability and severity; no forced major upgrades or unverified overrides. |
| Global npm package path changes across Node versions | Verify active paths; install/uninstall under the same Node 24 version-manager context; no sudo. |

## 32. Open questions

1. Will the repository formally raise Wrangler workflows to Node `>=22`, or must Wrangler be separately pinned to a validated Node-20-compatible line?
2. Which deployment path is currently authoritative: Cloudflare Pages Git integration or manual Wrangler Pages deploy?
3. Is HTTPS CA trust acceptable in this WSL environment, or should the initial Portless verification use explicit non-TLS/custom-port mode?
4. Should optional global tool installation remain workstation documentation only, or should a future user-level setup script be specified separately?
5. Should Groups C-E be implemented now, or deferred until after security Groups A and B are stable?
6. Where should dependency audit exceptions and upstream tracking for Drizzle Kit's transitive esbuild be recorded?

## Implementation evidence

- Bun remains authoritative, `bun.lock` is the only project lockfile, and no `package-lock.json` was created.
- Approved Groups A, C, D, and E were applied with targeted Bun commands. Wrangler and `@cloudflare/workers-types` remain unchanged because Group B is blocked by the documented Node.js compatibility conflict.
- Portless `0.14.0` and agent-browser `0.29.1` were installed globally under NVM Node.js `v24.13.0`; npm remained `11.6.2`.
- Portless named-host routing was verified on an unprivileged HTTPS port because WSL system CA trust was denied without elevated permissions. Direct `http://localhost:3000` remained available.
- agent-browser completed a named-host open, accessibility snapshot, harmless navigation, `/tmp` screenshot, and clean shutdown. No browser state or generated screenshots were added to the repository.
- Frozen install, check, build, unit tests, `git diff --check`, and `test ! -f package-lock.json` passed. A disposable clean install and Wrangler/D1 verification were also completed earlier in the rollout and remained valid.
- `bun audit` remains non-zero with 11 findings concentrated in transitive Wrangler/Miniflare, Drizzle Kit, and cookie/tooling paths; no forced upgrade or override was applied.
- The clean Playwright rerun failed once on the export prompt assertion at `tests/smoke.playwright.ts:291` / line 329. 40 tests passed, 16 were skipped, and 1 failed. The failure lines up with the pre-existing uncommitted export/test work in `src/routes/export/+page.svelte` and `tests/smoke.playwright.ts`, which were not modified by this implementation.
- A traced one-test rerun against `tests/smoke.playwright.ts:291` reported that Playwright's configured web server could not start, but a direct `node node_modules/wrangler/bin/wrangler.js pages dev ...` startup succeeded immediately on the same machine. That points to a Playwright launcher-path issue rather than a broken app server.
- The existing five source skip markers were unchanged.

## Final recommendation

1. **Recommended Portless integration:** optional global Portless `0.14.0` under separate Node 24, using `portless alias gbf-account-manager 3000` against the existing `start-dev.sh` Wrangler server.
2. **Recommended agent-browser integration:** optional global agent-browser `0.29.1` under separate Node 24, with explicit native binary and Chrome for Testing download disclosure, disposable sessions, `/tmp` screenshots, and clean shutdown.
3. **Node.js compatibility decision:** do not upgrade the repository to Node 24; use a separate Node 24 toolchain for optional tools. Resolve the existing Wrangler Node >=22 versus documented Node 20 mismatch before updating Wrangler.
4. **Package groups recommended for update:** Groups A, C, D, and E were implemented. Group B, Wrangler/workers-types, remains deferred until the Node decision.
5. **Packages explicitly deferred:** Playwright 1.61, all unrelated major framework updates, Drizzle/Drizzle Kit changes without an upstream release, and project-local Portless/agent-browser dependencies.
6. **Global npm CLI:** leave npm `11.6.2` unchanged; it matches local Node 24.13.0 and no verified tooling requirement needs an update.
7. **Proposed files and lockfile impact:** dependency groups change only `package.json`, `bun.lock`, and directly affected docs; optional tooling changes documentation only and does not touch `bun.lock`.
8. **Security defaults:** pinned versions, Bun-only project changes, no blanket update, no sudo, no automatic CA/service/hosts changes, explicit lifecycle/binary review, disposable browser state, and no claim that a clean audit proves security.
9. **Remaining implementation blockers:** explicit Wrangler Node-baseline decision, active deployment-path confirmation, optional Portless CA trust policy in WSL, and resolution/re-run of the unrelated Playwright failures.

Implementation is complete subject to the recorded verification exceptions.
