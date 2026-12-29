import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { sessions, users } from '../app/db/schema';
import { loginWithTokenAndPin, registerUser, setUserPin, type AppDb } from '../app/lib/auth';
import { createTestDb } from './helpers/test-db';

function holdTwoUpdates(db: ReturnType<typeof createTestDb>) {
  let arrivals = 0;
  let release!: () => void;
  const bothUpdates = new Promise<void>((resolve) => {
    release = resolve;
  });

  const waitForBoth = () => {
    arrivals += 1;
    if (arrivals === 2) release();
    return bothUpdates;
  };

  function wrap<T extends object>(builder: T): T {
    return new Proxy(builder, {
      get(target, property, receiver) {
        const method = Reflect.get(target, property, receiver);
        if (typeof method !== 'function') return method;
        if (property === 'then' || property === 'run' || property === 'get') {
          return (...args: unknown[]) =>
            waitForBoth().then(() => Reflect.apply(method, target, args));
        }
        return (...args: unknown[]) => {
          const result = Reflect.apply(method, target, args);
          return result && typeof result === 'object' ? wrap(result as object) : result;
        };
      },
    });
  }

  const concurrentDb = new Proxy(db, {
    get(target, property, receiver) {
      const method = Reflect.get(target, property, receiver);
      if (property === 'update' && typeof method === 'function') {
        return (...args: Parameters<typeof db.update>) =>
          wrap(Reflect.apply(method, target, args) as object);
      }
      return typeof method === 'function' ? method.bind(target) : method;
    },
  });

  return { db: concurrentDb as unknown as AppDb, updateArrivals: () => arrivals };
}

async function countSessions(db: ReturnType<typeof createTestDb>) {
  return (await db.select({ id: sessions.id }).from(sessions).all()).length;
}

test('initial PIN setup is single-use and keeps the account recoverable', async () => {
  const db = createTestDb();
  const appDb = db as unknown as AppDb;
  const { token, userId } = await registerUser(appDb);

  expect(await setUserPin(appDb, userId, '2468')).not.toBeNull();
  const storedPin = await db
    .select({ pinHash: users.pinHash, pinSet: users.pinSet })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  expect(storedPin?.pinSet).toBe(true);
  expect(await countSessions(db)).toBe(1);

  expect(await setUserPin(appDb, userId, '1357')).toBeNull();
  expect(await countSessions(db)).toBe(1);
  expect(await loginWithTokenAndPin(appDb, token, '2468')).not.toBeNull();
  expect(await loginWithTokenAndPin(appDb, token, '1357')).toBeNull();
  expect(
    (await db.select({ pinHash: users.pinHash }).from(users).where(eq(users.id, userId)).get())
      ?.pinHash,
  ).toBe(storedPin?.pinHash);
});

test('concurrent first PIN requests have one persisted winner and one session', async () => {
  const db = createTestDb();
  const appDb = db as unknown as AppDb;
  const { token, userId } = await registerUser(appDb);
  const concurrent = holdTwoUpdates(db);

  const results = await Promise.all([
    setUserPin(concurrent.db, userId, '2468'),
    setUserPin(concurrent.db, userId, '1357'),
  ]);

  expect(concurrent.updateArrivals()).toBe(2);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await countSessions(db)).toBe(1);

  const storedPin = (
    await db.select({ pinHash: users.pinHash }).from(users).where(eq(users.id, userId)).get()
  )?.pinHash;
  const firstPinWorks = await loginWithTokenAndPin(appDb, token, '2468');
  const secondPinWorks = await loginWithTokenAndPin(appDb, token, '1357');
  expect(Number(Boolean(firstPinWorks)) + Number(Boolean(secondPinWorks))).toBe(1);
  expect(results[0] ? firstPinWorks : secondPinWorks).not.toBeNull();
  expect(results[0] ? secondPinWorks : firstPinWorks).toBeNull();
  expect(
    (await db.select({ pinHash: users.pinHash }).from(users).where(eq(users.id, userId)).get())
      ?.pinHash,
  ).toBe(storedPin);
});

test('a failed session insert leaves the winning PIN usable for login', async () => {
  const db = createTestDb();
  const appDb = db as unknown as AppDb;
  const { token, userId } = await registerUser(appDb);
  db.$client.run(
    `CREATE TRIGGER reject_test_sessions BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT, 'synthetic session insert failure'); END`,
  );

  await expect(setUserPin(appDb, userId, '2468')).rejects.toThrow();
  expect(
    (await db.select({ pinSet: users.pinSet }).from(users).where(eq(users.id, userId)).get())
      ?.pinSet,
  ).toBe(true);
  expect(await countSessions(db)).toBe(0);

  db.$client.run('DROP TRIGGER reject_test_sessions');
  expect(await loginWithTokenAndPin(appDb, token, '2468')).not.toBeNull();
  expect(await loginWithTokenAndPin(appDb, token, '1357')).toBeNull();
});
