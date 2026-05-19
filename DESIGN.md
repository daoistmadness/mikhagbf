# DESIGN.md — Architectural Decisions and Rationale

This document captures the *why* behind key architectural decisions in this codebase.
Read this before scoping new features or proposing structural changes. Understanding
the reasoning prevents well-intentioned changes from violating design intent.

---

## 1. The product is a database and exporter, not an AI chatbot

**Decision**: The application has no in-app AI. It is a structured data store with an
export endpoint optimized for external AI consumption.

**Why**: An in-app AI chat interface was prototyped and removed in v0.1.0. The core
problem it solved — giving an AI agent accurate GBF account context — is better solved
by a clean, structured JSON export than by an embedded chatbot with access to raw DB
queries. External agents (Claude, Gemini) are more capable, more up-to-date, and easier
to swap than an embedded model.

**Implication**: Do not add AI inference, streaming, or model API calls to this
application. The AI layer lives outside. This app's job is to make the exported data
as accurate and complete as possible.

---

## 2. Browser-side sync, not server-side

**Decision**: GBF Wiki data is fetched in the user's browser via `/sync-tool` and
posted to `/api/sync/import/*`. The server never fetches from the Wiki directly.

**Why**: The GBF Wiki runs behind Cloudflare and aggressively blocks server-side
requests with 403s. Browser-based fetches use the user's own session and IP, bypassing
WAF blocks. Server-side sync was implemented and removed in v0.1.0 after repeated
failures.

**Implication**: Do not re-introduce server-side Wiki fetching. If a user reports sync
failures, the fix is in the browser-side sync tool, not in a new server fetch path.

---

## 3. Registry identity is canonical and variant-aware

**Decision**: `characters.name` is the unique identity key for characters, including
variant suffixes. `Alexiel (Grand)` and `Alexiel (Summer)` are separate rows, not
one row with a variant field.

**Why**: GBF character variants have meaningfully different kits, elements, and
tactical roles. Collapsing them to a base name loses information that is critical
for AI team-building advice. The GBF Wiki Cargo API returns variant names as distinct
entries — using the Wiki name directly as the identity key keeps the import logic
simple and idempotent.

**Implication**: Never strip or normalize variant suffixes from character names during
import, export, or display. The name field is the canonical identity — treat it as
an opaque string.

---

## 4. Copy state lives on copy tables, not grid slots

**Decision**: Inventory depth (`quantity`, `awakening`, `transcendence_level`) lives
on `weapon_copies` and `summon_copies`. Grid slots (`grid_weapons`, `grid_summons`)
store only what is equipped in that slot (`stars`, `transcendence_level`, `augmentation`).

**Why**: A player may own three copies of a Dark Opus weapon with different awakening
configurations. Grid slots reference which weapon is equipped and at what state —
they do not duplicate the full inventory record. This separation keeps copy state
authoritative in one place and allows grid slots to represent a specific equipped
configuration without mutating inventory.

**Implication**: Copy state is never inferred or invented from grid slot data. Export
consumers should read `weapon_copies`/`summon_copies` for inventory depth and
`grid_weapons`/`grid_summons` for equipped configuration. These are complementary,
not redundant.

---

## 5. Transcendence is a separate column from stars

**Decision**: `transcendence_level` (0–5, representing Levels 210–250) is a separate
integer column from `stars` (0–5, representing uncap depth) on copy tables and grid
slots.

**Why**: In GBF, transcendence is not a "6th star." It is a distinct progression system
with five stages that unlock different level caps and skill effects. A single `uncap_level`
column ranging 0–10 would be counter-intuitive to query, impossible to display correctly
in the UI, and would collapse the five transcendence stages into an arbitrary range.
Separate columns map cleanly to the game's own distinction between the two systems.

**Implication**: Never merge `stars` and `transcendence_level` into a single column.
When displaying weapon state in the UI, always show both values independently.

---

## 6. Augmentation is free-text, not an enum

**Decision**: `grid_weapons.augmentation` is a nullable text column with no enum
constraint.

**Why**: The list of valid Pendulums, Gauph Keys, and Transcendence Keys in GBF
changes with every major content update. An enum would require a schema migration
every time Cygames adds a new key tier or balance change — a losing maintenance battle.
Free-text keeps the schema stable while the UI layer handles dropdowns, validation,
and suggestions. The AI export consumer receives the string as-is and interprets it
directly.

**Implication**: Do not add an enum constraint to `augmentation`. If the UI needs a
validated list of valid values, maintain that list in a UI-layer constant, not in the
database schema.

---

## 7. Augmentation lives on grid slots, not copy tables

**Decision**: `augmentation` is on `grid_weapons` (grid slot level), not on
`weapon_copies` (inventory level).

**Why**: In GBF, augmentation keys are equipped per grid slot, not per inventory copy.
A player may own one Dark Opus weapon and use it in multiple grids with different
Pendulums equipped depending on the fight. Tracking augmentation on the inventory copy
would force a single "default" augmentation per weapon, losing the per-grid flexibility
that is central to endgame optimization.

**Implication**: There is no concept of a "default augmentation" on a weapon copy.
Augmentation is always grid-specific. Do not add `augmentation` to `weapon_copies`.

---

## 8. Highlander is opt-in, not automatic

**Decision**: Highlander duplicate checks are controlled by a per-grid boolean
(`grids.highlander_enabled`). When disabled, no duplicate warnings are shown and no
duplicate data is included in the export.

**Why**: Highlander (unique weapon names across a grid) is a specific team-building
strategy, not a universal constraint. Most GBF grids run multiple copies of the same
weapon (e.g. three Colossus Canes for magna grids). Auto-enabling Highlander would
produce false positive warnings for the majority of grids. The decision to run
Highlander belongs to the player, not the application.

**Implication**: Never enable Highlander by default on new grids. Never warn about
duplicate weapons unless `highlander_enabled` is explicitly `true`. The AI export
must output a clean `{ "highlander": { "enabled": false } }` when disabled — do not
include duplicate/readiness data in the disabled state.

---

## 9. Highlander checks exclude Mainhand

**Decision**: Duplicate weapon checks for Highlander only evaluate `basic` and `extra`
slot weapons. The `mainhand` slot is excluded.

**Why**: In GBF, the Mainhand weapon is selected for its weapon proficiency bonus to
the MC, not for its grid contribution. It is common and intended to use the same weapon
as both Mainhand and a grid slot — for example, a Dark Opus weapon as Mainhand and
again in a basic slot. Including Mainhand in Highlander checks would produce false
positive duplicates for standard optimized setups.

**Implication**: The Highlander evaluation helper must always filter out `slotType ===
'mainhand'` before running duplicate checks. This is enforced in the pure server helper
— do not inline duplicate logic that omits this filter.

---

## 10. Export defaults to owned-only for weapons and summons

**Decision**: `/api/export/roster` returns the full character registry (with `is_owned`
flags) but only owned weapons and summons by default. The full weapon/summon registry
is available via `?include_unowned=true`.

**Why**: The full weapon and summon registry is large (~415 KB). For most AI analysis
queries — team building, grid optimization, progression advice — unowned weapons and
summons are irrelevant noise that inflates the context window and degrades response
quality. Owned-only (~90 KB) is the practical default. Characters are always exported
in full because `is_owned` on character rows is a meaningful signal for roster analysis.

**Implication**: Do not change the default export behavior. If a feature requires
unowned weapons or summons, it should explicitly request `?include_unowned=true` and
document why.

---

## 11. Registry timestamps are intentionally absent from exports

**Decision**: `created_at` and `updated_at` timestamps are stored in the DB but
excluded from `/api/export/roster` output.

**Why**: Timestamps on registry rows (when a weapon was synced from the Wiki) carry
no tactical value for AI roster analysis. Including them inflates payload size and
adds noise to every exported object. The export is optimized for AI consumption, not
for auditing or debugging.

**Implication**: Do not add timestamp fields to any export serializer. If debugging
sync timing is needed, that is a separate internal tool concern, not an export concern.

---

## 12. Backup and export are separate systems with separate contracts

**Decision**: `/api/backup/*` and `/api/export/roster` serve different purposes and
must not be conflated.

**Why**:
- **Backup** is a full DB snapshot for restore purposes. It includes raw table rows,
  schema version, and all columns. It is designed for disaster recovery and environment
  migration.
- **Export** is an AI-optimized payload. It is denormalized, filtered, and shaped for
  external agent consumption. It is not suitable for DB restore.

Using an export JSON as a backup input, or a backup JSON as an AI prompt, will produce
incorrect results in both cases.

**Implication**: Keep backup and export schemas strictly independent. Changes to export
shape do not require backup version bumps. Changes to DB schema do.

---

## 13. D1 compatibility is non-negotiable

**Decision**: All database code must be compatible with Cloudflare D1 (SQLite).

**Why**: The application is deployed on Cloudflare Pages with D1 as the only available
database. There is no Postgres, no Redis, no external DB. D1 constraints (no
`RETURNING` on batch operations, limited SQLite dialect, serverless execution model)
are permanent constraints, not temporary ones.

**Implication**: Do not use Postgres-specific SQL, Drizzle features that require
Postgres, or patterns that assume a persistent DB connection. Always test schema
changes against the local D1 emulator before proposing production migrations.
