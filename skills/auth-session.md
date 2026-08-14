---
name: auth-session
description: >
  Read for auth, session, user, login, logout, registration, or route-guard
  work. Use it when touching `app/lib/services/auth.ts`, `app/lib/auth-session.ts`,
  `app/routes/__root.tsx`, or `/api/auth/*` handlers.
---

## Stack / Context
- Token + PIN auth with `bcryptjs`
- Authenticated user resolved from session cookie
- Cookies: `auth_session`, `pending_auth_user`

## Patterns

### Auth Flow
Rule: Register returns a one-time token, set-pin consumes the pending cookie, login creates a session.
```ts
POST /api/auth/register -> token + pending_auth_user
POST /api/auth/set-pin -> auth_session
POST /api/auth/login -> auth_session
```

### User Access
Rule: Resolve user from session in server loaders and API routes.
```ts
const user = await getAuthenticatedUserFromRequest(request, db);
const userId = user.id;
```

## Pitfalls

- NEVER read auth state from the request body because authenticated user context is resolved from the session cookie.
- NEVER assume expired sessions survive validation because `validateSession` deletes expired session rows.
- NEVER change bcrypt cost casually because token and PIN hashes currently use `BCRYPT_ROUNDS = 8`.

## Constraints

- [ ] Sessions last 30 days and refresh when under the 29-day threshold
- [ ] Login is rate-limited by IP: 10 attempts per 15 minutes; success resets the counter
- [ ] Expired sessions are lazily cleaned during session creation for that user

## Examples (optional)

```ts
const session = await resolveSession(request, db);
if (!session?.user) {
  return apiError(401, 'UNAUTHORIZED', 'Authentication required');
}
```

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-06-04 -->
<!-- Applies to: mikhagbf -->
