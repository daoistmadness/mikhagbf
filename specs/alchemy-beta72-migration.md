# Alchemy beta.72 dependency migration

## Motivation

The release baseline uses Alchemy beta.70. Its Cloudflare runtime dependency
chain resolves the vulnerable archive extractor below:

```text
alchemy@2.0.0-beta.70
→ @distilled.cloud/cloudflare-runtime/vite-plugin@0.16.1
→ @puppeteer/browsers@2.13.2
→ extract-zip@2.0.1
```

`extract-zip <=2.0.1` is reported by the high-severity audit as
`GHSA-jmr9-qjv8-65gv` (unvalidated symlink path traversal), which blocks the
release gate.

## Rejected approaches

The following alternatives were investigated before this migration:

- A nested npm alias for `extract-zip` was rejected because Aube 1.38.0 with
  the frozen Bun lockfile refuses the alias under strict registry-integrity
  validation.
- Alchemy beta.70 with `@puppeteer/browsers@3.2.0` removes the advisory, but
  generated approximately 1,401 lines of broad lockfile churn unrelated to
  this remediation.
- Alchemy beta.71 still resolves `@puppeteer/browsers@2.13.2`, leaves the
  advisory in place, and is incompatible with the repository's Effect
  beta.102 runtime.
- Alchemy beta.72 without the coordinated Effect update still resolves the
  advisory and is incompatible with Effect beta.102.

## Selected migration

The selected dependency baseline is:

```text
alchemy              2.0.0-beta.72
effect               4.0.0-beta.105
@effect/platform-bun 4.0.0-beta.105
@effect/platform-node 4.0.0-beta.105
@puppeteer/browsers  3.2.0 through the narrow package override
```

The migration changes dependency/tooling resolution only. Application
behavior, schema, migrations, authentication, authorization, and UI behavior
remain outside its scope.

Aube's global 24-hour maturity gate remains enabled. Because this reviewed
beta.72 release was newer than that gate during resolution, the workspace
configuration excludes only the Alchemy beta.72 package and its published
Alchemy/Distilled companion packages from the age check; it does not disable
the gate globally.

## Safety invariants

- `TanStackStart`, `ProductionDatabase`, and `StageDatabase` logical resource
  names remain unchanged.
- Production D1 remains `gbf-account-db` with physical ID
  `4208d1ff-4b33-43b3-a8e5-900b43ee37cf`.
- `alchemy.run.ts` and the adopted production resource are not changed unless
  a beta.72 compatibility defect requires a narrowly reviewed adaptation.
- SQL schema files, migration files, and the migration journal remain
  unchanged through `0012_tidy_timeslip.sql`.
- Cloud tests continue to use one uniquely named disposable Worker/D1 stage;
  they never adopt or target production resources.
- No production plan mutation, migration, deployment, DNS, custom-domain, or
  secret operation is authorized by this migration.

## Verification requirements

The migration is accepted only after all of the following pass against the
same dependency baseline:

1. `aube ci --frozen-lockfile`.
2. `aube audit --audit-level high`, with no blocking `extract-zip` advisory.
3. `bun run check`, `bun run lint`, `bun run test`, and `bun run build`.
4. `E2E_STAGE=e2e bun run test:e2e`, including the existing dark-only,
   accessibility, authorization, export semantics, and responsive checks.
5. Exactly one `bun run test:cloud` cycle with independent cleanup
   verification.
6. Read-only staging and production Alchemy plans with no unexpected resource
   create, replace, delete, adoption, migration, D1 identity, DNS, domain,
   secret, or unrelated infrastructure operation.
7. A clean, signed local commit followed by the deterministic release checks
   required for the committed state.

Push and production deployment remain separate owner-authorized actions.
