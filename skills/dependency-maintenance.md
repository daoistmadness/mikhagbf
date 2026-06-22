---
name: dependency-maintenance
description: >
  Read for package.json and bun.lock updates, Bun-managed dependency changes, npm
  registry inspection, audit triage, lockfile review, and Node/Bun/npm compatibility
  decisions, including Cloudflare tooling and Wrangler updates.
---

## Stack / Context
- Bun is authoritative for installs, scripts, and lockfile changes.
- `bun.lock` is authoritative; `package-lock.json` is not used.
- Read-only npm registry inspection is allowed.
- Re-check current package versions and Node requirements before every update.

## Patterns

### Narrow Bun Updates
Rule: Prefer targeted Bun commands over blanket updates.
```bash
bun outdated
bun update <package>@<version>
bun add -d <package>@<version>
```

### Compatibility Review
Rule: Check release notes, peers, engines, and repository usage before changing framework or tooling versions.
```bash
bun pm ls
bun pm untrusted
bun install --frozen-lockfile
```

### Audit Triage
Rule: Record advisory IDs, affected paths, severity, exposure, reachability, remediation, and decision.
```bash
bun audit
```

## Pitfalls

- NEVER run `npm install` or `npm update` for repository changes because that can create `package-lock.json` and bypass Bun authority.
- NEVER force a dependency override merely to get an audit to report zero findings.
- NEVER change the repository Node baseline implicitly just to satisfy an optional tool or candidate package.
- NEVER assume a newer version is safe without checking current docs, release notes, and the repo's actual usage.
- NEVER keep audit findings vague; record the package path, severity, exposure, and follow-up owner.

## Constraints

- [ ] Keep patch/minor updates separate from major migrations
- [ ] Review direct dependency changes and transitive lockfile churn
- [ ] Block Wrangler or related Cloudflare updates when Node requirements conflict with the documented repo baseline until separately reviewed
- [ ] Preserve the Playwright skip baseline unless a separate behavior change is approved
- [ ] Verify a frozen-lockfile install after any dependency change

## Examples

```bash
bun update svelte@5.56.3
bun add -d @types/bun@1.3.14
bun install --frozen-lockfile
```

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-06-22 -->
<!-- Applies to: mikhagbf -->
