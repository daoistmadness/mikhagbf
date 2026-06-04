---
name: auth-session
description: >
  Read for auth, session, user, login, logout, registration, or route-guard
  work. Use it when touching `src/hooks.server.ts`, `src/lib/server/auth.ts`,
  `src/app.d.ts`, or `/api/auth/*` handlers.
---

## Stack / Context
- Token + PIN auth with `bcryptjs`
- `event.locals.user` is the authenticated user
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
Rule: Use `locals.user.id` after the hook validates the session cookie.
```ts
const userId = locals.user.id;
```

## Pitfalls

- NEVER read auth state from the request body because authenticated user context is populated on `event.locals.user`.
- NEVER assume expired sessions survive validation because `validateSession` deletes expired session rows.
- NEVER change bcrypt cost casually because token and PIN hashes currently use `BCRYPT_ROUNDS = 8`.

## Constraints

- [ ] `App.Locals.user` is `AuthUser | null`
- [ ] `auth_session` is validated in `src/hooks.server.ts`
- [ ] Sessions last 30 days and refresh when under the 29-day threshold
- [ ] Login is rate-limited by IP: 10 attempts per 15 minutes; success resets the counter
- [ ] Expired sessions are lazily cleaned during session creation for that user

## Examples (optional)

```ts
const sessionId = event.cookies.get(AUTH_SESSION_COOKIE);
const user = sessionId ? await validateSession(db, sessionId) : null;
event.locals.user = user;
```

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-06-04 -->
<!-- Applies to: mikhagbf -->
