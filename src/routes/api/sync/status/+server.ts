import { count } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { characters, summons, weapons } from '../../../../../schema';

export const GET: RequestHandler = async ({ platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const db = getDb(env);

  const [characterCountRow, weaponCountRow, summonCountRow] = await Promise.all([
    db.select({ value: count() }).from(characters),
    db.select({ value: count() }).from(weapons),
    db.select({ value: count() }).from(summons)
  ]);

  const characterCount = Number(characterCountRow[0]?.value ?? 0);
  const weaponCount = Number(weaponCountRow[0]?.value ?? 0);
  const summonCount = Number(summonCountRow[0]?.value ?? 0);

  return json({
    data: {
      characters: { count: characterCount, synced: characterCount > 0 },
      weapons: { count: weaponCount, synced: weaponCount > 0 },
      summons: { count: summonCount, synced: summonCount > 0 }
    }
  });
};
