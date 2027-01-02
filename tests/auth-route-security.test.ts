import { isLocalTestRequest, pendingRegistrationCookie } from '../app/lib/http';
import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { eq } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { migrationEntries } from './helpers/migration-layout';
import * as schema from '../app/db/schema';
import {
  PENDING_REGISTRATION_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  setUserPin,
  validateSession,
  type AppDb
} from '../app/lib/auth';
import { resolveSession } from '../app/lib/auth-session-core';
import { authEntryHref, isAuthenticationEntryPath, isPublicPagePath, safeReturnPath } from '../app/lib/route-security';
import { isAdministrator, requireAdministrator } from '../app/lib/admin-auth';
import { resolveRouteSessionForRequest } from '../app/lib/route-session';

function createAuthDb() {
  const sqlite = new Database(':memory:');
  sqlite.run('PRAGMA foreign_keys = ON');
  const migrationsDir = join(import.meta.dir, '../migrations');
  for (const migration of migrationEntries(migrationsDir)) {
    for (const statement of readFileSync(migration.sqlPath, 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement);
    }
  }
  return drizzle({ client: sqlite });
}

describe('authentication route security helpers', () => {
  test('accepts only same-origin application paths for return navigation', () => {
    expect(safeReturnPath('/characters')).toBe('/characters');
    expect(safeReturnPath('/grids/Fire?grid_id=2')).toBe('/grids/Fire?grid_id=2');
    expect(safeReturnPath('/profile#security')).toBe('/profile#security');
    expect(safeReturnPath('https://evil.example')).toBe('/');
    expect(safeReturnPath('//evil.example/path')).toBe('/');
    expect(safeReturnPath('javascript:alert(1)')).toBe('/');
    expect(safeReturnPath('data:text/html,<h1>bad</h1>')).toBe('/');
    expect(safeReturnPath('/\\\\evil.example')).toBe('/');
    expect(safeReturnPath('%2F%2Fevil.example')).toBe('/');
  });

  test('keeps private-by-default route classification explicit', () => {
    expect(isPublicPagePath('/landing')).toBe(true);
    expect(isPublicPagePath('/assets/index.css')).toBe(true);
    expect(isPublicPagePath('/favicon.ico')).toBe(true);
    expect(isPublicPagePath('/login')).toBe(true);
    expect(isPublicPagePath('/welcome')).toBe(true);
    expect(isPublicPagePath('/share/public-roster')).toBe(true);
    expect(isPublicPagePath('/gbf/grid-planning')).toBe(true);
    expect(isPublicPagePath('/setups/manage')).toBe(false);
    expect(isPublicPagePath('/roster/characters')).toBe(false);
    expect(isPublicPagePath('/')).toBe(true);
  });

  test('builds a safe public entry path and recognizes auth entry pages', () => {
    expect(authEntryHref('/roster/characters')).toBe('/?next=%2Froster%2Fcharacters');
    expect(authEntryHref('https://evil.example')).toBe('/');
    expect(isAuthenticationEntryPath('/login')).toBe(true);
    expect(isAuthenticationEntryPath('/welcome')).toBe(true);
    expect(isAuthenticationEntryPath('/landing')).toBe(false);
  });

  test('centralizes database-role administrator authorization for shared mutations', async () => {
    const admin = { user: { id: 'admin-user', role: 'admin' } } as any;
    const nonAdmin = { user: { id: 'regular-user', role: 'user' } } as any;

    expect(isAdministrator(admin)).toBe(true);
    expect(requireAdministrator(admin)).toBeNull();
    expect(isAdministrator(nonAdmin)).toBe(false);
    const denied = requireAdministrator(nonAdmin);
    expect(denied?.status).toBe(403);
    expect(await denied?.json()).toMatchObject({ code: 'FORBIDDEN' });
  });

  test('pending PIN grants expire at the cookie lifetime and reject future timestamps', async () => {
    const db = createAuthDb();
    const pendingDb = db as unknown as AppDb;
    const originalNow = Date.now;
    const now = 1_800_000_000_000;
    Date.now = () => now;
    try {
      const expiredCreatedAt = now - PENDING_REGISTRATION_TTL_SECONDS * 1000;
      await db.insert(schema.users).values([
        {
          id: 'expired-pending',
          tokenHash: 'expired-token',
          pinHash: '',
          pinSet: false,
          createdAt: expiredCreatedAt,
          updatedAt: expiredCreatedAt
        },
        {
          id: 'future-pending',
          tokenHash: 'future-token',
          pinHash: '',
          pinSet: false,
          createdAt: now + 1,
          updatedAt: now + 1
        },
        {
          id: 'active-pending',
          tokenHash: 'active-token',
          pinHash: '',
          pinSet: false,
          createdAt: now - PENDING_REGISTRATION_TTL_SECONDS * 1000 + 1,
          updatedAt: now
        }
      ]);

      expect(
        pendingRegistrationCookie(
          new Request('https://example.test/api/auth/register'),
          'active-pending'
        )
      )
        .toContain(`Max-Age=${PENDING_REGISTRATION_TTL_SECONDS}`);
      expect(await setUserPin(pendingDb, 'expired-pending', '1234')).toBeNull();
      expect(await setUserPin(pendingDb, 'future-pending', '1234')).toBeNull();
      const rejectedUsers = await db
        .select({ id: schema.users.id, pinSet: schema.users.pinSet, pinHash: schema.users.pinHash })
        .from(schema.users);
      expect(rejectedUsers.filter(({ id }) => id !== 'active-pending')).toEqual([
        { id: 'expired-pending', pinSet: false, pinHash: '' },
        { id: 'future-pending', pinSet: false, pinHash: '' }
      ]);
      expect(await db.select().from(schema.sessions)).toHaveLength(0);

      const sessions = await Promise.all([
        setUserPin(pendingDb, 'active-pending', '1234'),
        setUserPin(pendingDb, 'active-pending', '5678')
      ]);
      expect(sessions.filter(Boolean)).toHaveLength(1);
      expect(
        await db
          .select({ id: schema.users.id, pinSet: schema.users.pinSet })
          .from(schema.users)
          .where(eq(schema.users.id, 'active-pending'))
      ).toEqual([{ id: 'active-pending', pinSet: true }]);
      expect(await db.select().from(schema.sessions)).toHaveLength(1);
      expect((await db.select().from(schema.sessions))[0]?.expiresAt).toBe(
        now + SESSION_TTL_SECONDS * 1000
      );
      expect(await setUserPin(pendingDb, 'active-pending', '9876')).toBeNull();
      expect(await db.select().from(schema.sessions)).toHaveLength(1);
    } finally {
      Date.now = originalNow;
    }
  });

  test('loads the current role with the session and observes role changes without replacing the session', async () => {
    const db = createAuthDb();
    await db.insert(schema.users).values({
      id: 'role-changing-user',
      tokenHash: 'not-a-token',
      pinHash: 'not-a-pin',
      pinSet: true,
      role: 'user',
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    await db.insert(schema.sessions).values({
      id: 'role-changing-session',
      userId: 'role-changing-user',
      expiresAt: Date.now() + 60_000
    });

    const userSession = await validateSession(db as any, 'role-changing-session');
    expect(userSession?.role).toBe('user');
    expect(isAdministrator({ user: userSession! })).toBe(false);

    await db.update(schema.users).set({ role: 'admin' }).where(eq(schema.users.id, 'role-changing-user'));
    const adminSession = await validateSession(db as any, 'role-changing-session');
    expect(adminSession?.session.id).toBe('role-changing-session');
    expect(adminSession?.role).toBe('admin');
    expect(isAdministrator({ user: adminSession! })).toBe(true);
  });

  test('expired sessions fail closed and are removed during validation', async () => {
    const db = createAuthDb();
    await db.insert(schema.users).values({
      id: 'expired-auth-user',
      tokenHash: 'not-a-token',
      pinHash: 'not-a-pin',
      pinSet: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    await db.insert(schema.sessions).values({
      id: 'expired-session',
      userId: 'expired-auth-user',
      expiresAt: Date.now() - 1
    });

    expect(await validateSession(db as any, 'expired-session')).toBeNull();
    expect(await db.select().from(schema.sessions)).toHaveLength(0);
  });

  test('shared session resolution treats a missing cookie as anonymous', async () => {
    const db = createAuthDb();
    expect(await resolveSession(db as any, new Request('https://gbfroster.mikuy.my.id/characters'))).toBeNull();
  });

  test('shared session resolution returns the user for a valid session on any host', async () => {
    const db = createAuthDb();
    await db.insert(schema.users).values({
      id: 'host-independent-user',
      tokenHash: 'not-a-token',
      pinHash: 'not-a-pin',
      pinSet: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    await db.insert(schema.sessions).values({
      id: 'valid-session',
      userId: 'host-independent-user',
      expiresAt: Date.now() + 60_000
    });

    for (const url of [
      'https://gbfroster.mikuy.my.id/roster/characters',
      'https://example.workers.dev/roster/characters',
      'http://localhost:3000/roster/characters'
    ]) {
      const user = await resolveSession(db as any, new Request(url, { headers: { Cookie: 'auth_session=valid-session' } }));
      expect(user?.id).toBe('host-independent-user');
    }
  });

  test('invalid sessions are anonymous and storage failures remain infrastructure errors', async () => {
    const db = createAuthDb();
    expect(await resolveSession(db as any, new Request('https://example.workers.dev/characters', { headers: { Cookie: 'auth_session=unknown' } }))).toBeNull();

    const failingDb = {
      select() {
        throw new Error('D1 unavailable');
      }
    };
    await expect(resolveSession(failingDb as any, new Request('https://example.workers.dev/characters', { headers: { Cookie: 'auth_session=broken' } }))).rejects.toThrow('D1 unavailable');
  });

  test('route authentication does not require an HTTP self-fetch', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected HTTP self-fetch'); }) as unknown as typeof fetch;
    try {
      const state = await resolveRouteSessionForRequest(
        new Request('https://gbfroster.mikuy.my.id/characters'),
        async () => null
      );
      expect(state).toEqual({ status: 'anonymous' });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test('test routes require a trusted local or E2E stage and a loopback URL', () => {
  const loopback = new Request('http://localhost/api/login-test');
  for (const stage of ['production', 'staging', 'unknown', undefined]) {
    expect(isLocalTestRequest(loopback, stage)).toBe(false);
  }
  for (const stage of ['local', 'e2e']) {
    expect(isLocalTestRequest(loopback, stage)).toBe(true);
    const remote = new Request('https://example.com/api/login-test', {
      headers: { Host: 'localhost', 'X-Forwarded-Host': 'localhost' }
    });
    expect(isLocalTestRequest(remote, stage)).toBe(false);
  }
});
