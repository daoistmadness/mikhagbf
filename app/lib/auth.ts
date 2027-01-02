import { and, eq, gt, lte, lt, isNull } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { sessions, users, type UserRole } from '../db/schema';
import type { D1Database } from '@cloudflare/workers-types';
import { getDb } from '../db/client';

export type AppDb = ReturnType<typeof getDb>;

export const AUTH_SESSION_COOKIE = 'auth_session';
export const PENDING_AUTH_COOKIE = 'pending_auth_user';

const TOKEN_LENGTH = 20;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_REFRESH_THRESHOLD_MS = 29 * 24 * 60 * 60 * 1000;
const PENDING_TTL_SECONDS = 30 * 60;
const BCRYPT_ROUNDS = 8;

export const SESSION_TTL_SECONDS = SESSION_TTL_MS / 1000;
export const PENDING_REGISTRATION_TTL_SECONDS = PENDING_TTL_SECONDS;

export type AuthUser = {
  id: string;
  role: UserRole;
  pinSet: boolean;
  publicSlug: string | null;
  publicExport: boolean;
  session: {
    id: string;
    expiresAt: number;
  };
};

export function generateSecureNumericToken(length = TOKEN_LENGTH) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => String(byte % 10)).join('');
}

export async function generateTokenLookup(token: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function nowMs() {
  return Date.now();
}

function sessionExpiresAt() {
  return nowMs() + SESSION_TTL_MS;
}

export function isValidToken(token: unknown): token is string {
  return typeof token === 'string' && /^\d{20}$/.test(token);
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{4,8}$/.test(pin);
}

export async function registerUser(db: AppDb) {
  const token = generateSecureNumericToken();
  const tokenHash = await bcrypt.hash(token, BCRYPT_ROUNDS);
  const tokenLookup = await generateTokenLookup(token);
  const userId = crypto.randomUUID();
  const timestamp = nowMs();

  await db.insert(users).values({
    id: userId,
    tokenHash,
    tokenLookup,
    pinHash: '',
    pinSet: false,
    createdAt: timestamp,
    updatedAt: timestamp
  });

  return { token, userId };
}

export async function registrationTokenStatus(db: AppDb, userId: string, token: string) {
  if (!isValidToken(token)) return 'invalid' as const;
  const tokenLookup = await generateTokenLookup(token);
  const user = await db
    .select({ tokenHash: users.tokenHash, pinSet: users.pinSet, createdAt: users.createdAt })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.tokenLookup, tokenLookup)))
    .get();
  if (!user || !(await bcrypt.compare(token, user.tokenHash))) return 'invalid' as const;
  const timestamp = nowMs();
  if (!user.pinSet && (user.createdAt <= timestamp - PENDING_TTL_SECONDS * 1000 || user.createdAt > timestamp)) return 'expired' as const;
  return user.pinSet ? 'initialized' as const : 'pending' as const;
}

export async function verifyTokenAndPin(db: AppDb, userId: string, token: string, pin: string) {
  const tokenLookup = await generateTokenLookup(token);
  const user = await db
    .select({ tokenHash: users.tokenHash, pinHash: users.pinHash })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.pinSet, true), eq(users.tokenLookup, tokenLookup)))
    .get();
  return Boolean(user && await bcrypt.compare(token, user.tokenHash) && await bcrypt.compare(pin, user.pinHash));
}

export async function setUserPin(db: AppDb, userId: string, pin: string) {
  const timestamp = nowMs();
  const pinHash = await bcrypt.hash(pin, BCRYPT_ROUNDS);

  const initialized = await db
    .update(users)
    .set({ pinHash, pinSet: true, updatedAt: timestamp })
    .where(
      and(
        eq(users.id, userId),
        eq(users.pinSet, false),
        gt(users.createdAt, timestamp - PENDING_TTL_SECONDS * 1000),
        lte(users.createdAt, timestamp)
      )
    )
    .returning({ id: users.id })
    .get();

  if (!initialized) return null;

  return createSession(db, userId);
}

export async function createSession(db: AppDb, userId: string) {
  await db.delete(sessions).where(
    and(
      eq(sessions.userId, userId),
      lt(sessions.expiresAt, Date.now())
    )
  );

  const session = {
    id: crypto.randomUUID(),
    userId,
    expiresAt: sessionExpiresAt()
  };

  await db.insert(sessions).values(session);
  return session;
}

export async function validateSession(db: AppDb, sessionId: string): Promise<AuthUser | null> {
  const timestamp = nowMs();
  const row = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      userId: users.id,
      role: users.role,
      pinSet: users.pinSet,
      publicSlug: users.publicSlug,
      publicExport: users.publicExport
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, sessionId))
    .get();

  if (!row) return null;

  if (row.expiresAt <= timestamp) {
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    return null;
  }

  return {
    id: row.userId,
    role: row.role,
    pinSet: row.pinSet,
    publicSlug: row.publicSlug,
    publicExport: row.publicExport,
    session: {
      id: row.sessionId,
      expiresAt: row.expiresAt
    }
  };
}

export function shouldRefreshSession(session: AuthUser['session']) {
  return session.expiresAt - nowMs() < SESSION_REFRESH_THRESHOLD_MS;
}

export async function refreshSession(db: AppDb, sessionId: string) {
  await db
    .update(sessions)
    .set({ expiresAt: sessionExpiresAt() })
    .where(eq(sessions.id, sessionId));
}

export async function deleteSession(db: AppDb, sessionId: string) {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function loginWithTokenAndPin(db: AppDb, token: string, pin: string) {
  const lookupHash = await generateTokenLookup(token);

  const fastMatch = await db
    .select({
      id: users.id,
      tokenHash: users.tokenHash,
      pinHash: users.pinHash,
      pinSet: users.pinSet
    })
    .from(users)
    .where(and(eq(users.pinSet, true), eq(users.tokenLookup, lookupHash)))
    .get();

  if (fastMatch) {
    if (!(await bcrypt.compare(token, fastMatch.tokenHash))) return null;
    if (!(await bcrypt.compare(pin, fastMatch.pinHash))) return null;
    return createSession(db, fastMatch.id);
  }

  const legacyCandidates = await db
    .select({
      id: users.id,
      tokenHash: users.tokenHash,
      pinHash: users.pinHash,
      pinSet: users.pinSet
    })
    .from(users)
    .where(and(eq(users.pinSet, true), isNull(users.tokenLookup)))
    .all();

  for (const candidate of legacyCandidates) {
    if (!(await bcrypt.compare(token, candidate.tokenHash))) continue;
    if (!(await bcrypt.compare(pin, candidate.pinHash))) return null;

    await db.update(users)
      .set({ tokenLookup: lookupHash, updatedAt: nowMs() })
      .where(eq(users.id, candidate.id));

    return createSession(db, candidate.id);
  }

  return null;
}
