# MEMORY.md

Concise durable project decisions for future agents.

## Stable Decisions

- This repository is a database-plus-exporter app for Granblue Fantasy roster management, not an in-app chatbot.
- Browser-side wiki sync is intentional because server-side GBF Wiki fetches can be blocked.
- `characters.name` is canonical and variant-aware.
- Registry rows and copy rows are separate concerns; copy state is authoritative.
- **Character ownership is stored in `character_ownership` (user_id, character_id) — not on the `characters` table.** Do not add `is_owned` or `notes` to `characters`.
- All user-owned tables must be scoped by the authenticated user ID resolved from the request session. Never query user-owned data without this scope.
- Highlander evaluation is opt-in, grid-controlled, and excludes Mainhand.
- Unix millisecond integers are the project timestamp standard.
- `/api/export/roster` is optimized for AI consumption and defaults to owned-only weapons and summons.
- Export scope and prompt coverage are separate concepts: `/api/export/roster` scope controls payload shape, while Full Auto single/all-element coverage is client-side prompt-builder state.
- Database backup and roster export are separate flows.
- Recurring Tasks replaced the older routine system.
- Cloudflare Workers and D1 compatibility via Alchemy v2 is a hard constraint.
- UI work preserves SSR and shadcn/Base UI semantic tokens.
- Authentication is Token + PIN — no email, no username, no PII. Tokens are 20-digit random numerics, shown once, non-recoverable.
- Sessions are 30-day cookie-based with sliding refresh. Expired sessions are lazily pruned on login, not via cron.
- New user accounts are seeded with `account_profile`, `unite_and_fight`, all 12 Eternals, all 10 Evokers, all Sandbox Zones, and all Proud Quest rows on PIN set via `registration-service.ts`.
- Public share links use 16-character random alphanumeric slugs stored on the `users` table. Disabled or unknown slugs return `404` to prevent enumeration.
- Admin-authored setup guides live under `/setups` and are database-backed in D1 (`setup_guides` table) with management at `/setups/manage`; keep them separate from `/gbf`, publish only `published: true`, never derive from private roster exports, and seed defaults from `app/lib/content/setup-guides.ts`.
- Rate limiting uses D1 counters keyed by IP — no external state needed. Login: 10 attempts/15 min. Share: 10 req/1 min. Expired counters are lazily pruned.
- bcryptjs cost factor is 8 (reduced from 10) to stay within Cloudflare Workers CPU limits. See `docs/SECURITY.md` for the PBKDF2 migration path if needed.
- **Database-backed admin gate and MediaWiki image-resolution caching protect registry synchronization.** The sync-tool UI and REST import endpoints require an authenticated session whose current `users.role` is `admin`; the former `ADMIN_USER_ID` binding is retired. Lookups check database caching (within a 180-day window) to omit payload fields; the server uses SQL coalesce to preserve them. MediaWiki queries are batched in groups of 50, limited to 3 parallel requests, handle 3-attempt exponential retries, and halt after 5 consecutive failures per type via a circuit breaker. Validated URLs strictly match the `https://gbf.wiki/Special:Redirect/file/` redirect pattern.
- **TanStack Start + Alchemy v2 Architecture**: The TanStack Start / Cloudflare Worker system is canonical. Svelte/SvelteKit archives were removed; reusable domain calculations and behavior tests are maintained in `app/lib/` and `tests/`.
- **Cloud tests are an explicit fourth layer, not a replacement.** `bun run test:cloud` uses Alchemy `alchemy/Test/Bun` to deploy and destroy one uniquely staged real Cloudflare Worker + D1 stack. Bun tests and local Alchemy-backed Playwright remain authoritative for deterministic domain/database and browser behavior. Production remains read-only outside approval-gated release work; see `specs/alchemy-cloud-testing.md`.
- **Application validation uses Zod.** The direct Valibot dependency is retired because active application code has no Valibot imports; tooling-owned transitive copies remain acceptable. TanStack Form validation is UX feedback only; server parsing, service rules, user scoping, and `users.role` authorization remain authoritative. See `specs/validation-standardization.md`.
- **Post-TanStack UI baseline is behavior-preserving and dark-only.** Shared controls and priority dashboard/readiness/export/grid/roster surfaces receive tablet target, contrast, focus, and semantic-state improvements; inactive Skyfall CSS remains retained for future work. See `specs/post-tanstack-ui-modernization.md`.

## Current Source Docs

- `PROJECT_CONTEXT.md` is the compact onboarding pack and documentation-maintenance rule.
- `ARCHITECTURE.md` contains the current system design and implementation rationale.
- `docs/API.md` defines API contracts and error codes.
- `docs/SETUP_GUIDES.md` documents the admin-authored setup guide authoring workflow and scaling model.
- `docs/UI_ENGINEERING_GUIDELINES.md` defines frontend and accessibility conventions.

## Update Rule

- Add a note here when the repo lands a stable architectural or product decision that future agents should reuse.
- Keep this file concise; link to deeper docs instead of duplicating them.
