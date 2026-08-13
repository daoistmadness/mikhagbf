# Grid Slot Identity and Sparse Rendering

## Status

Focused application fix specification. This change is local-only: it does not
alter the authenticated SSR boundary, API contracts, database schema, migration
history, Alchemy resources, or production data.

## Canonical identity

A multi-slot grid item is identified by the pair:

```text
slotType + slotIndex
```

Array position is not canonical identity. The supported zero-based slot groups
are:

```text
basic:0  basic:1  basic:2
extra:0  extra:1
sub:0    sub:1
sub_aura:0  sub_aura:1
```

The UI may display one-based labels such as `Basic 1`, `Basic 2`, or `Extra 1`,
but persistence and mutation payloads remain zero-based. The three concepts must
remain distinct:

| Concept | Meaning | Example |
| --- | --- | --- |
| Display number | User-facing one-based label | `Basic 2` |
| Array position | Position in the returned JavaScript array | `0` |
| Canonical `slotIndex` | Persisted identity within `slotType` | `1` |

## Sparse collections

Grid service responses may contain only occupied slots. This response:

```ts
[
  { slotIndex: 1, weapon: WeaponB }
]
```

means that canonical slot `1` is occupied and canonical slot `0` is empty. It
must not be interpreted as slot `0` being occupied merely because the object is
at array position `0`.

Consumers must resolve a slot using its explicit `slotIndex`. The current grid
service does not guarantee padded or index-addressable arrays.

## Rendering contract

For every displayed multi-slot card:

```text
render slot N
→ locate the item whose slotIndex === N
→ render that item
→ if none exists, render Empty
```

The UI must not use `slots[N]` for sparse service responses. A lookup by array
position is valid only for a data structure explicitly guaranteed to be padded
and index-addressable; the grid service does not provide that guarantee.

The affected groups are:

```text
weapons.basic
weapons.extra
summons.sub
summons.sub_aura
```

The single-slot groups remain unchanged:

```text
weapons.mainhand
summons.main
summons.friend
```

## Mutation contract

Existing mutation behavior is preserved:

```text
slotType + slotIndex
→ replacement payload
→ replaceGridSlots()
→ canonical persistence
```

Rendering must not replace canonical slot identity with the display number or
array position. Clearing and replacing a sparse slot must target the same
`slotType + slotIndex` pair.

## Reconciliation contract

After a mutation:

```text
mutation
→ router invalidation
→ loader/server function
→ canonical service data
→ render by slotIndex
```

The UI must remain correct when the refreshed collection is sparse. Local
optimistic state must not compete with canonical loader data merely to hide a
rendering error.

## Required examples

### Sparse basic weapon

```text
Basic 1 = Empty
Basic 2 = Weapon B
```

Canonical response:

```ts
[
  { slotIndex: 1, weapon: WeaponB }
]
```

Expected render:

```text
Basic 1 = Empty
Basic 2 = Weapon B
```

### Sparse Extra weapon

```text
Extra 1 = Empty
Extra 2 = Weapon X
```

Expected render:

```text
Extra 1 = Empty
Extra 2 = Weapon X
```

### Sparse sub summon

```text
Sub 1 = Empty
Sub 2 = Summon Y
```

Expected render:

```text
Sub 1 = Empty
Sub 2 = Summon Y
```

### Mutation after sparse load

Starting state:

```text
Basic 1 = Empty
Basic 2 = Weapon B
```

Changing Basic 2 to Weapon C must send:

```text
payload slotType = basic
payload slotIndex = 1
```

The canonical rows must be:

```text
basic:0 absent
basic:1 Weapon C
```

After invalidation and reload, the UI must still render:

```text
Basic 1 = Empty
Basic 2 = Weapon C
```

Clearing Basic 2 must leave both Basic 1 and Basic 2 empty, without creating or
targeting a row for `basic:0`.

## Scope and invariants

The implementation is limited to the grid rendering/helper layer and focused
regression coverage. It must preserve:

- the authenticated `createServerFn` SSR boundary and shared services;
- route-owned `grid_id`, `validateSearch`, and `loaderDeps` behavior;
- strict loader error handling and router invalidation;
- serialized full-replacement writes and `replaceGridSlots()` persistence;
- API endpoints, schema, migrations, Alchemy resources, authentication,
  Highlander rules, mainhand distinction, and picker datasets.

No production deployment, push, migration, infrastructure change, or production
D1 mutation is part of this specification.
