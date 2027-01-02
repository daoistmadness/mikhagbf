import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import * as schema from '../app/db/schema';
import { createTestDb, seedUser } from './helpers/test-db';

test('deleting one user preserves another user’s weapon copies and grid slots', async () => {
  const db = createTestDb();
  const userA = 'cascade-user-a';
  const userB = 'cascade-user-b';
  await seedUser(db, userA);
  await seedUser(db, userB);
  const [weapon] = await db
    .insert(schema.weapons)
    .values({
      name: 'Cascade Test Weapon',
      element: 'Fire',
      type: 'Sword',
      series: 'Omega',
    })
    .returning();
  const [copyA] = await db
    .insert(schema.weaponCopies)
    .values({
      userId: userA,
      weaponId: weapon.id,
      stars: 4,
      quantity: 1,
    })
    .returning();
  const [copyB] = await db
    .insert(schema.weaponCopies)
    .values({
      userId: userB,
      weaponId: weapon.id,
      stars: 5,
      quantity: 1,
    })
    .returning();
  const [gridA] = await db
    .insert(schema.grids)
    .values({
      userId: userA,
      name: 'User A grid',
      element: 'Fire',
      category: 'Manual',
    })
    .returning();
  const [gridB] = await db
    .insert(schema.grids)
    .values({
      userId: userB,
      name: 'User B grid',
      element: 'Fire',
      category: 'Manual',
    })
    .returning();
  await db.insert(schema.gridWeapons).values([
    {
      gridId: gridA.id,
      slotType: 'basic',
      slotIndex: 0,
      weaponId: weapon.id,
      weaponCopyId: copyA.id,
      stars: 4,
    },
    {
      gridId: gridB.id,
      slotType: 'basic',
      slotIndex: 0,
      weaponId: weapon.id,
      weaponCopyId: copyB.id,
      stars: 5,
    },
  ]);

  await db.delete(schema.users).where(eq(schema.users.id, userA));

  expect(
    await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, userA)),
  ).toHaveLength(0);
  expect(await db.select().from(schema.grids).where(eq(schema.grids.userId, userA))).toHaveLength(
    0,
  );
  expect(
    await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, userB)),
  ).toEqual([expect.objectContaining({ id: copyB.id, quantity: 1, stars: 5 })]);
  expect(
    await db.select().from(schema.gridWeapons).where(eq(schema.gridWeapons.gridId, gridB.id)),
  ).toEqual([expect.objectContaining({ weaponCopyId: copyB.id, weaponId: weapon.id, stars: 5 })]);
});
