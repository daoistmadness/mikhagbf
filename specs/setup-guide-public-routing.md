# P1 Public Setup Guide Route Contract

## Status

Implementation specification for the public Setup Guides listing and detail
routes. This is a local application fix only. It does not change the
authenticated `/api/setups` contract, setup-guide mutations, the management
route, D1 schema, migrations, or Alchemy resources.

## Public visibility contract

Published setup guides are public content:

```text
anonymous visitor
    ↓
published-only public data boundary
    ↓
setup-guide service
    ↓
D1
```

The public boundary hard-codes published-only visibility. It does not accept
`publishedOnly`, `includeDrafts`, `isAdmin`, or an equivalent client-controlled
visibility flag.

Draft and unpublished guides are never readable from `/setups` or
`/setups/$slug`. Regular authenticated users receive the same published-only
visibility as anonymous visitors. Administrators may see drafts through the
authorized `/setups/manage` surface and the authenticated API, not through a
public route.

## Route contract

`/setups` must render a successful public page for anonymous direct SSR and
reload, with a list of published guides. An empty published list is a valid
empty state; an authentication or service failure must not be converted into
that state.

`/setups/$slug` must render a published guide for anonymous direct SSR and
reload. A nonexistent or unpublished slug is unavailable through the public
route and must resolve with TanStack Router not-found semantics, not an
infrastructure error or a partial guide page.

The public route URLs, slugs, rendered content, metadata, and public SEO
behavior remain unchanged.

## Chosen data boundary

The public route loaders use dedicated GET server functions:

```text
public route loader
    ↓
public createServerFn
    ↓
listSetupGuides(..., { publishedOnly: true })
or getSetupGuideBySlug(..., { publishedOnly: true })
    ↓
D1
```

This keeps the route loader isomorphic and removes its dependency on the
authenticated HTTP loopback. It also leaves the externally useful API boundary
unambiguous:

```text
GET /api/setups
    ↓
authenticated session
    ↓
regular user: published only; admin: published and unpublished
```

The public routes do not make `/api/setups` anonymous, and `/setups/manage`
continues to use its existing authenticated/admin path in this P1 change.

## Response contract

The public server functions return application data directly:

```text
loadPublicSetupGuides()       → SetupGuide[]
loadPublicSetupGuide({slug})  → SetupGuide | null
```

The route loader consumes those direct values. It does not expect an API
`{ data: ... }` envelope, and it does not support multiple response shapes.
`null` for a missing or unpublished slug is converted by the route loader to a
not-found result.

## Error semantics

The public index distinguishes a legitimate empty list from a server or
database failure. No `catch(() => [])`, `catch(() => null)`, or default success
payload is allowed for the public loader.

For the detail route:

```text
published slug exists       → guide renders
missing/private slug        → 404/not-found route
server/database failure     → route error / 5xx behavior
```

Draft privacy is preserved even if a caller changes serialized input: the
public server function has no input that can request draft visibility.

## Management-route boundary

`/setups/manage` remains intentionally outside this P1 fix:

```text
/setups/manage loader
    ↓
authenticated session API loopback
    ↓
admin role check
    ↓
authenticated setup API loopback
    ↓
published and draft management data
```

It remains P2 authenticated SSR loopback debt. Its existing behavior must stay
intact: anonymous visitors are denied, authenticated non-admins cannot manage
guides, and administrators can load published and draft guides. A later
modernization may use:

```text
loadSetupManageData createServerFn
    ↓
authoritative server-side session and admin authorization
    ↓
setup-guide service with management visibility
    ↓
D1
```

That follow-up must preserve `/api/setups`, `/api/auth/session`, browser
mutation APIs, and the public published-guide boundary defined here.

## Regression contract

Coverage must prove:

1. Anonymous `/setups` direct SSR and reload render a known published guide.
2. Anonymous `/setups/$slug` direct SSR and reload render a known published
   guide.
3. Draft and missing slugs resolve safely as not found without leaking content.
4. Regular authenticated users see published guides but not drafts.
5. Administrators retain draft visibility on `/setups/manage`.
6. The authenticated API contract remains unchanged.
7. Public loader/service execution uses no authenticated `/api/setups`
   self-fetch and does not mask failures as empty data.
