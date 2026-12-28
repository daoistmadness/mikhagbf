---
name: dependency-maintenance
description: Maintain the Bun-owned dependency graph safely.
---

## Stack

- Bun 1.5.0 owns installs and `bun.lock`; do not create another lockfile.
- Node.js 24.19.0 remains in mise for supported local tools.
- TypeScript 7.1.2 (`tsc --noEmit`) is canonical; Bun lint and Prettier are the
  supported lint and formatting tools.

## Workflow

Prefer targeted updates. Review direct and transitive changes, peers, runtime
requirements, lifecycle scripts, advisories, and exposure. The lockfile must
remain reproducible, and package updates must respect the 24-hour release-age
policy in `bunfig.toml`.

```bash
bun update <package>
bun add --dev --exact <package>@<version>
bun audit --audit-level high
bun pm ls --all
bun pm untrusted
bun ci
```

Run the canonical typecheck, lint baseline, tests, build, and relevant browser
checks after dependency changes. Keep Prettier verification scoped until wider
formatting is reviewed.

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-12-28 -->
<!-- Applies to: mikhagbf -->
