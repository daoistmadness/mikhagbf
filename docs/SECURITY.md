# Security Model

## Authentication

- Token + PIN, no PII collected.
- 20-digit cryptographically random token (`crypto.getRandomValues`).
- PIN: 4–8 digits, bcryptjs cost factor 8.
- Tokens shown once on registration — cannot be recovered if lost.
- Sessions: 30-day expiry, sliding refresh after 24h.
- Session cookie: `HttpOnly`, `Secure`, `SameSite=Strict`.
- `users.token_lookup` stores `SHA-256(token)` so login can use an indexed lookup before bcrypt verification.
- The raw token is never stored. Login still verifies the located row with bcrypt on both token and PIN.
- `token_lookup` is nullable for legacy users during migration. Successful legacy logins backfill the lookup immediately so the account moves onto the indexed path.

## Rate Limiting

- Login: max 10 attempts per IP per 15-minute window (D1-backed).
- Public share: max 10 requests per IP per minute (D1-backed).
- Public export mutations: max 20 authenticated enable/disable/regenerate operations per user per hour (D1-backed).
- Counter increments use a single atomic SQL upsert (`INSERT ... ON CONFLICT DO UPDATE ... RETURNING`), so concurrent requests cannot overwrite each other's attempts and expired windows reset atomically on access. The global expired-row cleanup runs through the exported maintenance helper `cleanupExpiredRateLimits` rather than the request hot path.
- Each namespace retains at most one row per distinct key, but abandoned IP keys remain after expiry until cleanup. The cleanup query uses the counter key's primary-key index; the local query-plan regression test verifies three indexed searches and no full-table scan. Row growth depends on distinct IPs seen, not request volume, and production growth has not been measured.
- Infrastructure-level rate limiting (Cloudflare WAF) recommended as an additional layer in production.

## Data Isolation

- All user-owned data scoped to `user_id` from session (never client input).
- `ON DELETE CASCADE` from users table cleans all user data on account removal.
- Registry tables (characters, weapons, summons) are shared and read-only from a user perspective.

## Public Export Links

- Optional, user-controlled.
- 16-character alphanumeric random slug (~83 bits entropy).
- Slug does not expose user ID or username.
- The public profile showcase at `/share/[slug]` is read-only and intentionally omits auth-sensitive data such as token hashes, PIN hashes, session IDs, and token lookup values.
- Raw AI-ready export JSON is available separately at `/share/[slug]/json`.
- Disabled exports return `404` — identical to unknown slug, for both the HTML profile and raw JSON endpoints.
- Rate limited: 10 requests per IP per minute.

## Response Headers

Public and application responses use a standard Cloudflare Worker security header baseline:

- `Content-Security-Policy`: `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; img-src 'self' data: https:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'`
- `Strict-Transport-Security`: `max-age=31536000; includeSubDomains; preload`
- `X-Frame-Options`: `DENY`
- `X-Content-Type-Options`: `nosniff`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Cross-Origin-Opener-Policy`: `same-origin`
- `Cross-Origin-Resource-Policy`: `same-origin`
- `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`

## Dependency Audit & Security Release Gates

The repository maintains an automated dependency audit policy:

- **Release Gate**: All production releases require `0` High and `0` Critical security advisories (`bun audit --audit-level high`).
- **Moderate / Low Policy**: Moderate and Low advisories are audited and scheduled for deliberate dependency maintenance batches rather than opportunistic hotfixes during feature deployments.
- **Audit Verification**: Run `bun audit --audit-level high` during pre-release verification. Dated release snapshots are recorded in `MIGRATION_LOG.md`.

## Dependency Vulnerability Resolutions

- **GHSA-mrhx-c7xc-m3w5 (Zod)**: Zod 3.25.76 was affected by the constrained-array memory exhaustion advisory, and the app uses Zod validation on request payloads, including registry imports. Zod is pinned to 4.6.7, with the same resolution applied to CLI tooling whose current manifests still declare Zod 3. `bun audit --audit-level high` reports no known high or critical vulnerabilities. Typecheck, all Bun tests, Chromium E2E, production build, `tanstack libraries --json`, and `shadcn info` pass on this resolution. Recheck the override when those tools publish manifests accepting Zod 4.

The lockfile pins exact package versions and integrity hashes. `bunfig.toml`
requires a 24-hour minimum release age when resolving new versions; Bun does
not re-check versions already pinned in `bun.lock` against that age. Bun's
default lifecycle-script allowlist is used without adding a package-specific
trust entry. Unlike the former strict package-manager mode, Bun does not jail
approved lifecycle scripts or enforce publisher-provenance non-downgrade
evidence. The workflow therefore exposes Cloudflare credentials only to Alchemy
plan/deploy/destroy steps, never dependency installation, lint, tests, or build.
The Bun audit gate fails on registry errors and reports published package
advisories, but it does not replace a separate malicious-package feed or
publisher-provenance policy; dependency additions still require review.
- **Vite and ws**: Global resolutions select Vite 8.4.6 and ws 8.23.4 to cover their security advisories across dependencies that otherwise pin older 8.x releases. Production build and local Worker E2E pass with these versions.
- **Moderate dev-tool advisories**: The 2026-12-26 audit findings were resolved with narrowly scoped dependency resolutions. `@hono/node-server` is pinned to 2.1.13, which fixes the static-path advisory and subsequent 2.x advisories; it requires Node 20+ and peers with Hono 4. Drizzle Kit's ESM loader now resolves esbuild 0.25.12, already used by Drizzle Kit and above the advisory's patched minimum. TanStack Create's `rimraf` range accepts 6.1.6; that release resolves Glob 15.0.12 and Minimatch 11.0.23, outside the reported vulnerable ranges. Keep these resolutions only while the upstream ranges remain compatible and recheck them on the next toolchain update.
- **Alchemy peer dependencies**: Alchemy `2.0.0-beta.88`'s Effect Node and Effect/Vitest adapters declare peers on Redis (`redis`) and Vitest. The project installs `redis` 5.10.0 and `vitest` 5.1.2 as development dependencies, with Effect packages aligned to 4.2.2. Bun Test remains the repository's test runner, no Redis service is configured, and neither peer package is bundled into the Worker. `@types/bcryptjs` was removed because `bcryptjs` 3.0.3 ships its own declarations.

## Authentication Hashing

Token and PIN hashes use `bcryptjs` with cost factor 8.

If CPU timeout errors occur in production, migrate to Web Crypto PBKDF2:
- Algorithm: `PBKDF2-SHA256`
- Iterations: `100,000`
- Available natively via `crypto.subtle.deriveBits` — no dependency required
- Migration requires re-hashing all existing credentials on next login (store both old and new hash during transition, remove old after re-hash)

Do not reduce cost factor below 8 without a full security review.

## Known Gaps (deferred to post-launch)

- No Cloudflare Cron Trigger for bulk session cleanup (manual SQL required).
- No CLI, admin route, or Cloudflare Cron Trigger invokes `cleanupExpiredRateLimits`. If an owner approves an operational entry point, a daily run would bound abandoned-row retention to about one day beyond the longest one-hour window; exact storage thresholds and alerts need a baseline row count and D1 usage metrics. Until then, abandoned keys can persist indefinitely.
- No account deletion flow.
- No admin token revocation tooling.
- bcryptjs PBKDF2 migration path documented but not implemented.
- Infrastructure-level WAF rules not configured in codebase.
