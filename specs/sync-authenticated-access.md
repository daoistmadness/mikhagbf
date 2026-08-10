# Rejected Spec: Make Registry Sync Available to Every Authenticated User

## Status

Rejected before production release. The active release policy keeps registry
synchronization administrator-only; this file records an intermediate local
experiment and must not be used as current authorization guidance.

## Goal

Allow any authenticated account to open `/sync-tool`, use the bounded same-origin
GBF Wiki proxy, and submit the existing reviewed registry import flow without
matching `ADMIN_USER_ID`.

This does not make synchronization anonymous. Login/session validation remains
required, and the page continues to use browser-first fetching, preview-before-
import, schema validation, bounded proxy queries, and explicit import confirmation.

## Scope

Remove only the admin authorization check from:

- `GET /sync-tool`
- `GET /api/wiki`
- `POST /api/sync/import/characters`
- `POST /api/sync/import/weapons`
- `POST /api/sync/import/summons`

Keep `ADMIN_USER_ID` authorization for setup-guide management and unrelated admin
surfaces. Keep the retired server-side sync endpoints retired.

## Security and data behavior

- Anonymous callers continue to receive the existing login redirect or `401` API
  response.
- Authenticated users remain constrained to the fixed `gbf.wiki` origin and the
  existing allowlisted Cargo/image/parse query shapes.
- Import payloads continue through the existing Zod validation and service layer.
- Imports remain idempotent and must preserve character ownership/notes, weapon
  copies, summon copies, grids, teams, and progression state.
- No schema, migration, public export, backup, or registry deletion behavior changes.

## Required updates

- Remove the sync-only `ADMIN_USER_ID` checks and administrator-only UI/error copy.
- Update API/security documentation and the route-security matrix to distinguish
  authenticated sync access from genuinely admin-only setup-guide mutations.
- Update the existing sync specs so they no longer describe registry sync as
  administrator-only.

## Verification

- Update proxy, authentication, and sync UI tests for authenticated non-admin
  access and anonymous rejection.
- Verify unsupported proxy queries still return `400 VALIDATION_ERROR`.
- Run focused sync/auth tests, `bun run check`, `bun run test`, the relevant serial
  Playwright flow, `bun run build`, and `git diff --check`.
- Do not run a production import or deployment as part of local implementation.
