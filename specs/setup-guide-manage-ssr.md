# Specification: Setup Guide Management (`/setups/manage`) SSR Modernization

## 1. Overview & Architectural Goal

The Setup Guide admin management page (`/setups/manage`) currently uses an `apiFetch` loopback during initial server-side rendering (SSR), querying `/api/auth/session` and `/api/setups` over HTTP sub-requests.

This specification modernizes `/setups/manage` to use TanStack Start `createServerFn` for authoritative server-side session resolution and admin role verification, directly querying the shared `setup-guides` domain service.

## 2. Server Boundary & Auth Contracts

### A. Access States & Discrimination
The server function `loadSetupManagePageDataForAuthenticatedUser` enforces admin authorization inside the server boundary:

1. **Anonymous / Invalid Session**:
   * Returns `{ isAdmin: false, guides: [], error: 'Sign in to manage setup guides.' }`
2. **Authenticated Regular User (`role: 'user'`)**:
   * Returns `{ isAdmin: false, guides: [], error: 'Administrator privileges are required.' }`
3. **Authenticated Administrator (`role: 'admin'`)**:
   * Directly calls `listSetupGuides(db, { publishedOnly: false })`
   * Returns `{ isAdmin: true, guides: SetupGuide[] }`

### B. Security & Isolation Invariants
* **Authoritative Role Check**: Uses `isAdministrator(auth)` server-side. No client-supplied `userId` or `role` input is accepted.
* **Public Route Isolation**: Public server functions (`loadPublicSetupGuides`, `loadPublicSetupGuide`) in `app/lib/setup-guide.functions.ts` remain strictly hard-coded to `publishedOnly: true`.

## 3. Route & Invalidation Contract

* **Route Loader**: `app/routes/setups/manage.tsx` calls `loadSetupManagePageData()`.
* **Zero Loopback Invariant**: Initial SSR loader execution for `/setups/manage` must NOT trigger `apiFetch('/api/auth/session')` or `apiFetch('/api/setups')`.
* **API Route Preservation**: `/api/setups` and `/api/auth/session` remain intact for browser mutations and third-party API clients.
