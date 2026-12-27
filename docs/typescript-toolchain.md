# TypeScript and Engineering Toolchain

## Pinned tools

- Aube 2.2.12 owns dependencies and the `bun.lock` lockfile.
- Bun 1.5.0 runs scripts, the native linter, and the Bun test suite.
- TypeScript 7.1.2 is an exact development dependency and the canonical `tsc` compiler.
- Node.js 24.19.0 remains the Vite and Wrangler toolchain runtime.
- Prettier 3.10.3 is an exact development dependency.

Install the graph reproducibly with:

```bash
aube install --frozen-lockfile
```

## Type checking

`bun run check` runs `tsc --noEmit` with the pinned TypeScript compiler. The
project keeps this as the canonical check. `bun check --no-script` is available
for comparison and reported no diagnostics in 316 files. `tsc --listFilesOnly`
enumerated 322 repository files outside dependencies. Bun does not expose a
comparable file list, so exact coverage equivalence is unverified and Bun's
checker must not replace `tsc`.

The TypeScript 6 compatibility checkpoint identified three migrations:
remove deprecated `baseUrl` while preserving the explicit `@/*` path mapping,
include `vite/client` declarations for checked CSS side-effect imports, and
use `process.env` for child-process environments whose values must be strings.
The `types` list remains explicit for Workers, Node, Bun, and Vite.

## Native Bun lint

- `bun run lint` invokes Bun 1.5.0's built-in linter directly.
- `bun run lint:baseline` is the CI gate. It compares current diagnostics with
  `scripts/bun-lint-baseline.json` and fails when it finds a new diagnostic.
  Resolved baseline entries do not fail the check.
- `bun run lint:type-aware` runs Bun's optional type-aware rules.
- `bun run lint:fix` applies only Bun's non-dangerous autofixes.

The standard lint baseline currently contains 782 findings, all warnings.
Most are `@typescript-eslint/no-explicit-any` (635: 463 in tests, 141 in app,
31 in scripts) and `@typescript-eslint/no-unused-vars` (140: 88 in tests, 25
in app, 25 in scripts, and 2 at the repository root). The remaining seven are
four best-effort empty catches in the TanStack Intent hooks, one caught-error
wrapper that deliberately keeps server details out of a client-facing
message, Alchemy's `Effect.gen` adapter with no yielded effect, and the
control-character regex used to reject unsafe return paths. The last is an
intentional security check. The baseline checker compares duplicate counts
and a whitespace-normalized source-context hash in addition to the
repository-relative path, rule, severity, and message. It ignores line and
column movement so formatting and code movement do not by themselves create a
new finding. Tests cover duplicate multiplicity, formatting movement, and
unrelated warnings with the same rule and message. The previously resolved
unused cloud-test import, setup-route hook warning, twelve confirmed
unused-assignment, constant-binding, and escape findings, and one preserved
CLI parse-error cause were removed from the baseline.

Legacy SvelteKit files and the generated TanStack route tree are excluded by
`bunfig.toml`. New diagnostics must be fixed or deliberately reviewed; do not
expand the baseline to hide an unreviewed warning.

The optional type-aware pass still reports eight `only-throw-error` errors in
route loaders and `beforeLoad` hooks. Each is TanStack Router's documented
control-flow contract: `redirect()` and `notFound()` return sentinel values
that routes intentionally throw. The pass reports no remaining confirmed
actionable errors after the awaited mutation and CLI promises, test helper
method binding, and runtime version checks were corrected. It also reports
3,241 existing warnings, primarily unsafe access and `any` usage across tests
and application code; these remain a separately reviewed cleanup backlog and
are not used as a gate that rewards mechanical edits.

## Formatting

`.prettierrc.json` uses the existing two-space source indentation, single
quotes, semicolons, trailing commas, and a 100-column print width. The package
manifest retains its existing tab indentation. `.prettierignore` protects
lockfiles, migration history and metadata, generated route output, build and
test artifacts, patches, and protected roster exports.

`bun run format` writes all supported files. `bun run format:check` checks the
full supported scope. CI currently uses `bun run format:check:scope`, which
checks ten qualified files across configuration, scripts, tests, and
documentation. This scope now includes the lint-baseline helper and its
regression tests. Do not run the full formatter on a broad dirty worktree
without separating the mechanical formatting changes first.

## CI and release boundaries

CI runs the lint baseline check, scoped Prettier verification, canonical
typecheck, Bun unit/integration tests, production build, and isolated local
Chromium E2E. It never runs formatter write mode. Cloud lifecycle tests remain
a separate explicit workflow.

This tooling update does not clear the existing migration 0009 data-loss or
tracked-export privacy blockers and does not authorize any remote or production
operation.
