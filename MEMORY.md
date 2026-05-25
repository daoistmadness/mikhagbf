# MEMORY.md

Concise durable project decisions for future agents.

## Stable Decisions

- This repository is a database-plus-exporter app for Granblue Fantasy roster management, not an in-app chatbot.
- Browser-side wiki sync is intentional because server-side GBF Wiki fetches can be blocked.
- `characters.name` is canonical and variant-aware.
- Registry rows and copy rows are separate concerns; copy state is authoritative.
- Highlander evaluation is opt-in, grid-controlled, and excludes Mainhand.
- Unix millisecond integers are the project timestamp standard.
- `/api/export/roster` is optimized for AI consumption and defaults to owned-only weapons and summons.
- Database backup and roster export are separate flows.
- Recurring Tasks replaced the older routine system.
- Cloudflare Pages/D1 compatibility is a hard constraint.
- UI work should preserve SSR and DaisyUI semantic tokens.

## Current Source Docs

- `PROJECT_CONTEXT.md` is the compact onboarding pack and documentation-maintenance rule.
- `ARCHITECTURE.md` contains the current system design and implementation rationale.
- `docs/API.md` defines API contracts and error codes.
- `docs/UI_ENGINEERING_GUIDELINES.md` defines frontend and accessibility conventions.

## Update Rule

- Add a note here when the repo lands a stable architectural or product decision that future agents should reuse.
- Keep this file concise; link to deeper docs instead of duplicating them.
