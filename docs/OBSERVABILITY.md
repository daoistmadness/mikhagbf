# Observability Standard

Observability is designed before external services are provisioned. This project
does not automatically provision Axiom, an OTLP collector, or other paid/external
infrastructure as part of routine application work.

## Operational questions

The application and Cloudflare Worker diagnostics should make it possible to answer:

- which route and method failed?
- what status and duration occurred?
- was D1 involved, and did the query boundary fail?
- did authentication succeed, fail, or remain anonymous?
- which stage and release handled the request?

Authentication boundary events should distinguish anonymous, authenticated, and
admin-forbidden outcomes without recording credentials. Useful safe operations
include `auth.session.check`, `auth.login.failure`, `auth.logout`, and
`auth.admin.forbidden`; never attach the Recovery Token, PIN, cookie, or raw
authorization header to those events.

## Structured events

Application logs should be one JSON object per event with safe fields such as:

```json
{
  "level": "info",
  "event": "request.completed",
  "route": "/api/health",
  "method": "GET",
  "status": 200,
  "duration_ms": 12,
  "stage": "local",
  "request_id": "opaque-correlation-id",
  "operation": "health_check"
}
```

Use `console.info` for normal structured diagnostics, `console.warn` for degraded
fallbacks, and `console.error` for unexpected failures. `logStructuredEvent` writes
the `level` field and routes each severity to the matching console method; keep
normal request diagnostics structured and low-volume. Request IDs may be generated per request or derived
from a non-secret platform correlation header. User IDs must not be logged unless a
specific operational investigation requires an opaque internal correlation value.

Never log recovery tokens, PINs, password hashes, session cookies, Authorization
headers, backup contents, or secret binding values. Error responses to users should
remain safe and actionable rather than exposing stack traces or raw D1 errors.

## Instrumentation priorities

If instrumentation is added, prioritize boundaries with real diagnostic value:

1. token/PIN authentication and session verification;
2. D1-backed service operations;
3. backup/export generation and restore validation;
4. Wiki synchronization/import;
5. dashboard aggregation and other expensive loaders.

Do not add a span to every helper. Use Worker-native logs/traces first. Evaluate
OpenTelemetry compatibility only when a real backend and ownership model exist.

## Release metadata

Health and structured diagnostics may expose non-sensitive stage and application
version metadata. The current health contract keeps schema/export versions visible
and must not expose secret configuration. A future release pipeline may inject a
safe commit/version value through a documented non-secret binding; it must never
read arbitrary `process.env` values in route code.

## Cloudflare operations

Cloudflare Worker observability is the first operational source of truth for
deployed requests. Alchemy plan/apply output is infrastructure evidence, not an
application request trace. Production incidents should record stage, release,
route, request ID, status, and whether D1 was involved, without recording private
roster data.

Short-lived `@alchemy.run/test/Bun` stages intentionally do not provision Axiom/OTLP
resources. Their diagnostic surface is bounded test logging (stage, Worker name,
D1 name, workers.dev URL), Alchemy plan/apply output, `/api/health`, and Cloudflare
inspection during cleanup. Never log credentials or test-state authentication.
