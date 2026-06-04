---
name: drizzle-d1
description: >
  Read for schema, Drizzle query, D1 access, backup SQL, or migration
  tasks. Use it when editing `schema.ts`, inspecting `migrations/` or
  `drizzle/`, adding user-scoped queries, or reviewing D1-specific
  Drizzle patterns in server code.
---

## Stack / Context
- Cloudflare D1 + SQLite
- Drizzle ORM with `schema.ts` as source of truth
- `migrations/` is authoritative; `drizzle/` is generated output

## Patterns

### User-Scoped Queries
Rule: For authenticated data, scope queries with `locals.user.id`.
```ts
const userId = locals.user.id;
await db.select().from(grids).where(eq(grids.userId, userId));
```

### Drizzle Upsert
Rule: Use Drizzle conflict handling for unique user-owned rows.
```ts
await db.insert(characterOwnership).values({
  userId,
  characterId
}).onConflictDoNothing();
```

## Pitfalls

- NEVER apply generated migration output without inspecting it first because Drizzle on D1 frequently generates full table rebuilds (CREATE -> INSERT -> DROP) instead of additive ALTER TABLE. Replace with explicit ALTER TABLE ADD COLUMN if needed.
- NEVER read `drizzle/` as the production migration source because this repo treats `migrations/` as authoritative.
- NEVER source `userId` from the request body because authenticated scoping in this repo uses `locals.user.id`.

## Constraints

- [ ] Edit schema in `schema.ts`; inspect both `migrations/` and `drizzle/` before applying migration changes
- [ ] Keep authenticated queries scoped by `locals.user.id`
- [ ] Preserve shared registries as global tables unless the current schema already scopes them per user

## Examples (optional)

```ts
const userId = locals.user.id;
const rows = await db
  .select()
  .from(weaponCopies)
  .where(eq(weaponCopies.userId, userId));
```

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-06-04 -->
<!-- Applies to: mikhagbf -->
