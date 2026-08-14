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
- Rate limit counters self-clean on each request (lazy expiry).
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

- **Release Gate**: All production releases require `0` High and `0` Critical security advisories (`aube audit --audit-level high` or `bun audit`).
- **Moderate / Low Policy**: Moderate and Low advisories are audited and scheduled for deliberate dependency maintenance batches rather than opportunistic hotfixes during feature deployments.
- **Audit Verification**: Run `bun audit` or `aube audit` during pre-release verification. Dated release snapshots are recorded in `MIGRATION_LOG.md`.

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
- No account deletion flow.
- No admin token revocation tooling.
- bcryptjs PBKDF2 migration path documented but not implemented.
- Infrastructure-level WAF rules not configured in codebase.
