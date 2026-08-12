# Database-Backed Administrator Authorization

## Status

Proposed. This specification requires confirmation before application, migration,
test, or infrastructure files are changed.

## Goal

Replace environment-selected administrator authorization with a minimal,
database-backed `user | admin` role while preserving the existing DIY Token + PIN
authentication system and every existing user-ownership boundary.

## Current Authentication and Authorization

The identifiers in the current system have separate meanings and must remain
separate:

- **Recovery token**: a secret 20-digit login credential. Only its bcrypt hash and
  SHA-256 lookup hash are stored. It is not a user ID.
- **User ID**: a UUID generated during registration and stored in `users.id`. It is
  the stable account and ownership identifier.
- **Session ID**: an opaque UUID stored in `sessions.id` and in the HttpOnly,
  SameSite=Strict `auth_session` cookie. It resolves to `sessions.user_id` and is
  not a user ID or role.
- **Administrator role**: the current `users.role` value loaded during session
  validation. It is authorization state, not a credential.

The current request flow is:

```text
20-digit recovery token + PIN
-> token/PIN hash verification
-> D1 sessions row
-> auth_session cookie
-> sessions INNER JOIN users
-> AuthUser.id
-> AuthUser.role === 'admin'
```

`validateSession()` already joins the current `users` row for each authenticated
request. This is the correct place to load a mutable database role without copying
it into the session row or cookie.

Current administrator checks are centralized in `app/lib/admin-auth.ts` and used
at the server/API boundary for Wiki proxying, Wiki imports, canonical registry
mutations, setup-guide draft visibility, and setup-guide mutations. `/sync-tool`
also asks the protected `/api/wiki` endpoint in its loader before rendering its
controls. Anonymous API calls receive `401`; authenticated non-administrators
receive `403`.

The `/setups/manage` loader currently reports `isAdmin: true` even when its API
request fails. Its mutation APIs remain protected, but this route-level UX must be
made fail-closed as part of the authorization work.

## Architectural Reference

Follow TanStack Start's current authentication guidance:

- authentication state is resolved by the server from an opaque session;
- authorization is enforced at each server function/API data boundary;
- route guards and hidden UI are navigation/UX controls, not security controls;
- independently callable server handlers authorize themselves;
- mutable authorization is read from current server-side data, not treated as a
  permanent claim in a long-lived session.

## Proposed Authorization Model

Use a role field on the existing `users` table. A separate RBAC table is not
justified because the application currently needs only two application-wide roles
and has no permission, organization, or resource-scoped grant model.

Conceptual schema:

```sql
role TEXT NOT NULL DEFAULT 'user'
  CHECK (role IN ('user', 'admin'))
```

Application type:

```ts
export const userRoles = ['user', 'admin'] as const;
export type UserRole = (typeof userRoles)[number];
```

The root and runtime Drizzle schema copies must remain identical. New registrations
must rely on or explicitly supply the safe `user` default. No registration path,
migration, seed, or runtime heuristic may promote the first, oldest, newest, or
most active account.

The authenticated server user becomes conceptually:

```ts
type AuthUser = {
  id: string;
  role: 'user' | 'admin';
  // existing current-user/session fields remain
};
```

The authoritative request flow becomes:

```text
auth_session cookie
-> sessions row
-> sessions.user_id
-> current users row
-> current users.role
-> centralized administrator guard
```

Do not add `role` to `sessions`, cookies, local storage, or a client-authored
payload. Promotion and revocation must affect the next request made with an
existing valid session. Session lifetime, refresh, logout, secure-cookie behavior,
Token + PIN login, rate limiting, and recovery-token semantics remain unchanged.

Keep the existing centralized naming unless a rename materially improves clarity:

- `authenticateRequest()` resolves a current database-backed `AuthUser` and
  returns `401` when anonymous.
- `isAdministrator()` checks `auth.user.role === 'admin'` only.
- `requireAdministrator()` returns `403` for an authenticated non-admin.

No code may retain a scattered or fallback environment-based administrator
comparison in the end-state application authorization path.

## Protected Data Boundaries

The following existing boundaries must continue to use the centralized server-side
administrator guard:

- `GET /api/wiki`;
- `POST /api/sync/import/characters`;
- `POST /api/sync/import/weapons`;
- `POST /api/sync/import/summons`;
- canonical character creation and canonical identity-field changes;
- canonical weapon creation and updates;
- canonical summon creation and updates;
- setup-guide draft reads and setup-guide create/update/delete;
- any additional canonical/shared mutation discovered by the implementation audit.

User-owned character state, weapon copies, summon copies, grids, teams, recurring
tasks, profile data, exports, and backup data remain scoped by the authenticated
`users.id`. Database role does not weaken or replace ownership checks.

Expected direct API behavior:

```text
anonymous -> 401 UNAUTHORIZED
user      -> 403 FORBIDDEN for administrator-only operations
admin     -> passes the administrator gate, then normal validation/service rules
```

Registry deletion remains restricted according to its current explicit policy; this
change does not automatically make previously forbidden deletion available to an
administrator.

## Route UX

### `/sync-tool`

- Anonymous requests follow the existing unauthenticated redirect/error behavior.
- An authenticated `user` receives a forbidden presentation with no sync/apply
  controls or sensitive staged data.
- An authenticated `admin` can render the existing page.
- The loader obtains server-sourced authorization state. The React component does
  not reimplement role policy.
- The API guard remains authoritative even if a client bypasses route navigation.

### `/setups/manage`

- Replace the current fail-open `isAdmin: true` loader behavior with explicit
  anonymous, forbidden, success, and service-error handling.
- Do not render draft/setup mutation controls until server-side authorization has
  succeeded.
- Keep all mutation APIs independently guarded.

## Current User ID Presentation

Add the signed-in account's own User ID to the existing Profile/Account settings
surface, sourced from the validated server session. It may have a copy button.

Required copy:

```text
User ID
Stable account identifier used for operator-managed account authorization.

Recovery token
Secret sign-in credential. Never share it or use it as a User ID.
```

Do not redisplay, retrieve, log, or expose the recovery token. Ordinary users may
see only their own ID, never an account directory or other users' IDs.

## Operator-Only Administrator Command

Add repository scripts with a consistent Aube entry point, provisionally:

```sh
aubr admin:grant -- --stage <stage> <user-id>
aubr admin:revoke -- --stage <stage> <user-id>
```

The implementation must verify Aube's actual argument-forwarding syntax before
documenting these as final commands. The underlying script may use Bun as a runtime
and the Aube-installed Wrangler executable; Bun must not install or resolve
packages.

The command must:

1. require an explicit supported stage;
2. map that stage to an explicit reviewed D1 database name and, for remote
   databases, expected database/account identity;
3. reject production aliases or ambiguous targets;
4. validate canonical UUID syntax before constructing any query;
5. reject 20-digit recovery tokens and every non-UUID identifier;
6. verify the targeted user exists before mutation;
7. display only stage, verified database/account identity, current role, requested
   role, and a redacted User ID summary;
8. require an interactive, exact production confirmation that names the stage and
   database; do not support `--yes`;
9. update only `users.role` and `users.updated_at` for the exact user;
10. read back the exact row and fail unless the requested role is observed;
11. never print token hashes, recovery tokens, PIN hashes, session IDs, cookies, or
    credentials;
12. refuse to revoke the final administrator unless an additional explicit
    no-admin override and a second production confirmation are supplied.

Final-administrator protection must be atomic at the database mutation boundary.
The normal revocation statement must condition its update on another administrator
existing as part of that same SQL statement/transaction. A preliminary administrator
count may be shown to the operator, but a separate count followed by an unconditional
update is not sufficient because concurrent revocations could race. Only the
explicit no-admin override path may use a mutation that permits the final
administrator to be revoked.

There is no public, hidden, one-time, or test-only HTTP bootstrap endpoint. The
command must use documented Cloudflare/Wrangler interfaces, not package internals.
It must not infer a user from creation order, sessions, ownership, or activity.

Command logic should be split into pure validation/planning functions and a narrow
database executor so UUID, stage, confirmation, missing-user, readback, and
last-admin safety can be unit-tested without remote access.

## E2E and Local Test Model

The local-only login fixture remains unavailable off loopback and the disposable
E2E stage. It creates explicit database users:

```text
demo/e2e-user  -> users.role = user
e2e-admin-user -> users.role = admin
```

The fixture must no longer read the retired administrator environment identity. Admin E2E uses the same
`validateSession()` and `requireAdministrator()` implementation as production. It
does not use a header, cookie role, special user-ID comparison, production account,
or test-only authorization bypass.

Test coverage must include:

- registration stores/defaults to `role=user`;
- a valid session returns the current user role;
- changing `users.role` changes authorization on the next request using the same
  still-valid session;
- grant validation, missing-user handling, role update, and readback;
- revoke validation and final-admin protection;
- anonymous `401`, user `403`, and admin pass-through at direct endpoints;
- anonymous, user, and admin `/sync-tool` behavior;
- anonymous, user, and admin Wiki/registry mutation behavior;
- setup-manager route and setup-guide API behavior;
- canonical character/weapon/summon mutation checks;
- normal user-owned CRUD and cross-user isolation remain unchanged;
- role is not present in a user-controlled backup export and cannot be changed by
  backup restore.

Admin acceptance should continue using invalid request payloads where possible so a
`400 VALIDATION_ERROR` proves the guard passed without writing registry data or
calling the Wiki.

## Migration

Create one additive migration and inspect the generated SQL. The intended migration
is equivalent to:

```sql
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
  CHECK (role IN ('user', 'admin'));
```

Avoid a table rebuild. Existing users become `user`. The migration does not appoint
an administrator and does not inspect credentials, session rows, ownership rows, or
activity.

The account backup format intentionally excludes the `users` table. Keep `role`
outside backup export/restore so a user-controlled restore cannot grant or revoke
administrator status. No backup schema-version increment is needed solely for this
column, but add a regression test documenting that authorization state is excluded.

Apply and verify the migration only against disposable/local E2E state during
implementation. Production migration requires a separate explicit approval and a
fresh production backup according to the release checklist.

## Retired Administrator Environment Configuration Retirement

Retirement is staged; do not create an administrator lockout window.

### Local implementation release

- Add the schema and database role behavior.
- Make application authorization use `users.role` only.
- Remove E2E and test dependency on the retired administrator environment identity.
- The legacy Alchemy binding and secure environment requirement are removed by
  the separately reviewed cleanup release.
- Do not deploy this release until the production migration and explicit role grant
  have been completed and verified.

### Separately reviewed cleanup release

Only after the production role exists, is read back, and DB-backed authorization is
deployed and accepted, remove the retired administrator environment configuration
from:

- Alchemy Worker bindings and inferred/runtime environment types;
- `.env` and `.env.example` requirements;
- startup/E2E configuration;
- documentation and test helpers.

Run a production Alchemy plan before that cleanup deployment. Removal of the Worker
environment property is expected; any Worker/database/state logical identity
change, create, replacement, or deletion is a blocker.

## Production Rollout Plan

Do not execute this sequence as part of local implementation:

1. Implement the additive schema, DB role loading/guards, operator command, route
   UX, self User ID presentation, tests, and documentation locally while retaining
   the unused legacy binding.
2. Apply migrations to disposable local/E2E databases and pass the full safe gate.
3. Review source, migration SQL, operator-command dry-run/identity output, and the
   exact production D1 target.
4. Obtain explicit approval for a production D1 backup and this single production
   migration.
5. Back up production D1 privately, apply only the role migration, verify the
   column/constraint/default and unchanged row count.
6. Run the operator grant command against the explicitly verified production
   database and the intentionally selected `users.id`; approve that mutation
   separately.
7. Read back only the selected user's ID/role projection and confirm `admin`
   without exposing credentials or unrelated user data.
8. Run a read-only Alchemy production plan for the DB-backed authorization release.
9. Obtain explicit approval for the Worker deployment, then deploy it. The old
   administrator binding may remain present but unused during this compatibility
   release.
10. Perform bounded administrator acceptance without exposing credentials or
    writing registry data unnecessarily.
11. Prepare a separate cleanup patch removing the legacy binding and requirements.
12. Run and review another production plan, then obtain separate deployment
    approval. Stop on any unexpected identity/create/replace/delete change.

At every step, the currently deployed application continues using its old mechanism
until the database role has been granted, and the new application is not deployed
until that role is verified.

## Files to Create or Modify

Expected implementation scope (final names may vary only when current source makes
an equivalent existing location safer):

- `schema.ts`
- `app/db/schema.ts`
- one generated additive file under `migrations/`
- `migrations/meta/_journal.json` and the matching generated snapshot
- `app/lib/auth.ts`
- `app/lib/admin-auth.ts`
- `app/lib/route-auth.ts`
- `app/lib/server-loader-data.ts` or a focused server auth loader
- `app/routes/api/auth/session.ts`
- `app/routes/api/login-test.ts`
- `app/routes/profile.tsx`
- `app/routes/sync-tool.tsx`
- `app/routes/setups/manage.tsx`
- existing admin-only API routes if their guard call/type requires adjustment
- a focused operator script under `scripts/`
- `package.json`
- focused Bun and Playwright tests under `tests/`
- `.env.example`, Alchemy/runtime binding files, and environment docs only in the
  separately gated retirement patch
- `docs/API.md`, `docs/SETUP.md`, `docs/SETUP_GUIDES.md`,
  `docs/BEST_PRACTICES.md`, `docs/RELEASE_CHECKLIST.md`, and relevant project/agent
  context after behavior is implemented

Do not edit ignored `.env` values during local implementation.

## Input and Output Shapes

No public authentication credential shape changes.

`GET /api/auth/session` may add non-secret current-account fields:

```json
{
  "authenticated": true,
  "user": {
    "id": "current-users.id",
    "role": "user",
    "pin_set": true
  }
}
```

The role is informational for current-user UX only. Clients must not use it as the
security boundary. Administrator APIs still independently resolve current DB state.

No public endpoint accepts a role, administrator ID, recovery token, or bootstrap
request.

## Acceptance Criteria

- DIY Token + PIN authentication, recovery-token handling, D1 sessions, secure
  cookies, login rate limits, and session refresh/logout behavior are preserved.
- `users.role` is constrained to `user | admin`, defaults to `user`, and all
  existing rows migrate to `user` without inferred promotion.
- The current role is loaded from `users` on every authenticated request and is not
  persisted in a session or cookie.
- An existing session observes promotion/revocation on its next request.
- All administrator-only server/API boundaries use the centralized database-role
  guard and return `401`/`403` correctly.
- `/sync-tool` and `/setups/manage` fail closed in route UX while their APIs remain
  authoritative.
- A user can safely view/copy only their own User ID, with clear recovery-token
  separation.
- The operator command verifies stage, account/database, UUID, user existence,
  production confirmation, exact update, readback, and final-admin safety.
- There is no first-user auto-admin and no public/test authorization bypass.
- E2E users receive explicit DB roles and never use production credentials.
- Backup/restore cannot change authorization state.
- The initial local implementation does not mutate production, deploy, commit,
  push, or prematurely remove the legacy production binding.
- Before implementation handoff, run:

  ```sh
  aube install --frozen-lockfile
  aubr check
  aubr lint
  aubr test
  aubr build
  aubr test:e2e
  aube audit --audit-level high
  git diff --check
  ```

- Report skipped or failed commands exactly; do not claim remote/production
  verification from local tests.

## Out of Scope

- Any external authentication or authorization provider.
- Generalized RBAC, permissions, organizations, teams, or scoped grants.
- Changing recovery-token, PIN, cookie, session TTL, rate-limit, or ownership
  semantics.
- Automatically choosing or promoting an administrator.
- A public administrator bootstrap endpoint.
- Making registry deletion available where it is currently forbidden.
- Production migration, role mutation, Worker deployment, Alchemy apply/destroy,
  commit, or push.
- Removing the administrator environment configuration before the production role and DB-backed release are
  verified.
