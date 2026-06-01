# Security Model

## Authentication

- Token + PIN, no PII collected.
- 20-digit cryptographically random token (`crypto.getRandomValues`).
- PIN: 4–8 digits, bcryptjs cost factor 8.
- Tokens shown once on registration — cannot be recovered if lost.
- Sessions: 30-day expiry, sliding refresh after 24h.
- Session cookie: `HttpOnly`, `Secure`, `SameSite=Strict`.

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
- Disabled exports return `404` — identical to unknown slug.
- Rate limited: 10 requests per IP per minute.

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
