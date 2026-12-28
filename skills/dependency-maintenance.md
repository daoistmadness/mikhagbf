---
name: dependency-maintenance
description: >
  Read for package, lockfile, dependency, audit, and runtime compatibility changes.
---

## Stack

- Aube 2.2.12 owns installs and `bun.lock`; do not create another lockfile.
- Bun 1.5.0 runs scripts and tests. Node.js 24.19.0 is the Vite/Wrangler runtime.
- TypeScript 7.1.2 (`tsc --noEmit`) is canonical; Bun lint and Prettier are the
  supported lint and formatting tools.
- Read-only registry inspection is allowed. Recheck versions, release notes,
  peers, and runtime requirements before each update.

## Workflow

Prefer targeted changes. Separate patch updates from major migrations, review
direct and transitive changes, and record advisory ID, dependency path, severity,
exposure, remediation, and owner. Do not use overrides merely to silence audits,
or change Node's baseline implicitly. Preserve the Playwright skip baseline.

```bash
aube outdated
aube update <package>@<version>
aube add -D --save-exact <package>@<version>
aube audit
aube peers check
aube install --frozen-lockfile
```

Run the canonical typecheck, lint baseline, tests, and build after dependency
changes. Keep Prettier verification scoped until wider formatting is reviewed.

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-12-27 -->
<!-- Applies to: mikhagbf -->
