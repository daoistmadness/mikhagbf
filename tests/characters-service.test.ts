import { describe, expect, test } from 'bun:test';
import * as schema from '../app/db/schema';
import { bulkUpdateCharacters, listAllCharactersForRoster, listCharacters } from '../app/lib/services/characters';
import { createTestDb, seedUser } from './helpers/test-db';

describe('Characters Service', () => {
  test('character listing and bulk updates stay scoped to the requesting user', async () => {
    const db = createTestDb();
    const userId = 'p1-character-user';
    const otherUserId = 'p1-other-character-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [first] = await db.insert(schema.characters).values({ name: 'P1 Character A', element: 'Fire', version: 'Standard', imageFile: 'P1 Character A.png', imageUrl: 'https://gbf.wiki/Special:Redirect/file/P1_Character_A.png' }).returning();
    const [second] = await db.insert(schema.characters).values({ name: 'P1 Character B', element: 'Water', version: 'Grand' }).returning();
    await db.insert(schema.characterOwnership).values({ userId: otherUserId, characterId: first.id, isOwned: true, notes: 'Other account note' });

    await bulkUpdateCharacters(db as any, userId, [{ id: first.id, is_owned: true, notes: 'Scoped note', level: 120 }, { id: second.id, is_owned: true }]);
    const result = await listCharacters(db as any, userId, { limit: 50, offset: 0, ownedOnly: true });
    expect(result.total).toBe(2);
    expect(result.data.find((row: any) => row.id === first.id)?.notes).toBe('Scoped note');
    expect(result.data.find((row: any) => row.id === first.id)).toMatchObject({
      imageFile: 'P1 Character A.png',
      imageUrl: 'https://gbf.wiki/Special:Redirect/file/P1_Character_A.png'
    });
    expect((await listCharacters(db as any, otherUserId, { limit: 50, offset: 0, ownedOnly: true })).data.find((row: any) => row.id === first.id)?.notes).toBe('Other account note');
  });

  test('full roster retrieval searches beyond 100 while preserving ownership and copy isolation', async () => {
    const db = createTestDb();
    const userId = 'full-roster-user';
    const otherUserId = 'full-roster-other-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);

    const [targetCharacter] = await db.insert(schema.characters).values({ name: 'Full Registry Character Target', element: 'Water', version: 'Grand', updatedAt: 1 }).returning();
    await db.insert(schema.characters).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Registry Character ${index}`, element: 'Fire' as const, version: 'Standard' as const, updatedAt: 1 })));
    await db.insert(schema.characterOwnership).values([
      { userId, characterId: targetCharacter.id, isOwned: true, notes: 'Private target note' },
      { userId: otherUserId, characterId: targetCharacter.id, isOwned: true, notes: 'Other private note' }
    ]);

    const boundedCharacters = await listCharacters(db as any, userId, { limit: 100, offset: 0 });
    const fullCharacters = await listAllCharactersForRoster(db as any, userId);
    const fullWaterCharacters = await listAllCharactersForRoster(db as any, userId, { element: 'Water' });
    expect(boundedCharacters.data.some((row: any) => row.id === targetCharacter.id)).toBe(false);
    expect(fullCharacters.data).toHaveLength(151);
    expect(fullCharacters.data.find((row: any) => row.id === targetCharacter.id)).toMatchObject({ isOwned: true, notes: 'Private target note' });
    expect(fullCharacters.data.some((row: any) => row.isOwned === false)).toBe(true);
    expect(fullWaterCharacters.data.map((row: any) => row.id)).toEqual([targetCharacter.id]);
  });
});
