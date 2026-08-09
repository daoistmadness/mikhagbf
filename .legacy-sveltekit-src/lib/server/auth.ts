import { and, eq, lt, isNull } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { sessions, users } from '../../../schema';
import type { AppDb } from '$lib/db';
import type { Cookies } from '@sveltejs/kit';

export const AUTH_SESSION_COOKIE = 'auth_session';
export const PENDING_AUTH_COOKIE = 'pending_auth_user';

const TOKEN_LENGTH = 20;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_REFRESH_THRESHOLD_MS = 29 * 24 * 60 * 60 * 1000;
const PENDING_TTL_SECONDS = 30 * 60;
const BCRYPT_ROUNDS = 8;
const isDev = Boolean(import.meta.env?.DEV);

export type AuthUser = {
	id: string;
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

function cookieOptions(maxAge?: number) {
	return {
		httpOnly: true,
		secure: !isDev,
		sameSite: 'strict' as const,
		path: '/',
		...(maxAge === undefined ? {} : { maxAge })
	};
}

export function setPendingRegistrationCookie(cookies: Cookies, userId: string) {
	cookies.set(PENDING_AUTH_COOKIE, userId, cookieOptions(PENDING_TTL_SECONDS));
}

export function clearPendingRegistrationCookie(cookies: Cookies) {
	cookies.delete(PENDING_AUTH_COOKIE, cookieOptions(0));
}

export function setSessionCookie(cookies: Cookies, sessionId: string) {
	cookies.set(AUTH_SESSION_COOKIE, sessionId, cookieOptions(Math.floor(SESSION_TTL_MS / 1000)));
}

export function clearSessionCookie(cookies: Cookies) {
	cookies.delete(AUTH_SESSION_COOKIE, cookieOptions(0));
}

export function isValidToken(token: unknown): token is string {
	return typeof token === 'string' && /^\d{20}$/.test(token);
}

export function isValidPin(pin: unknown): pin is string {
	return typeof pin === 'string' && /^\d{4,8}$/.test(pin);
}

export async function registerUser(db: AppDb, preferredUserId?: string) {
	const token = generateSecureNumericToken();
	const tokenHash = await bcrypt.hash(token, BCRYPT_ROUNDS);
	const tokenLookup = await generateTokenLookup(token);
	const userId = preferredUserId || crypto.randomUUID();
	const timestamp = nowMs();

	if (preferredUserId) {
		const existing = await db.select({ id: users.id, pinSet: users.pinSet }).from(users).where(eq(users.id, preferredUserId)).get();
		if (existing) {
			await db.update(users).set({ tokenHash, tokenLookup, pinSet: false, updatedAt: timestamp }).where(eq(users.id, preferredUserId));
			return { token, userId: preferredUserId };
		}
	}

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

export async function setUserPin(db: AppDb, userId: string, pin: string) {
	const timestamp = nowMs();
	const pinHash = await bcrypt.hash(pin, BCRYPT_ROUNDS);

	const existing = await db
		.select({ id: users.id, pinSet: users.pinSet })
		.from(users)
		.where(eq(users.id, userId))
		.get();

	if (!existing || existing.pinSet) return null;

	await db
		.update(users)
		.set({ pinHash, pinSet: true, updatedAt: timestamp })
		.where(eq(users.id, userId));

	return createSession(db, userId);
}

export async function createSession(db: AppDb, userId: string) {
	// Lazy cleanup of expired sessions for this user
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

export async function cleanupExpiredSessions(db: AppDb) {
	await db.delete(sessions).where(lt(sessions.expiresAt, nowMs()));
}

/**
 * loginWithTokenAndPin attempts a fast deterministic lookup using token_lookup (SHA-256).
 * If the user has a legacy account (no token_lookup yet), it falls back to a linear scan.
 * Upon successful legacy login, the token_lookup is backfilled.
 */
export async function loginWithTokenAndPin(db: AppDb, token: string, pin: string) {
	const lookupHash = await generateTokenLookup(token);

	// 1. Fast path: Direct deterministic lookup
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

	// 2. Slow path: Legacy linear scan fallback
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

		// 3. Backfill missing token_lookup on successful legacy login
		await db.update(users)
			.set({ tokenLookup: lookupHash, updatedAt: nowMs() })
			.where(eq(users.id, candidate.id));

		return createSession(db, candidate.id);
	}

	return null;
}

export async function hasPinnedUser(db: AppDb, userId: string) {
	const row = await db
		.select({ id: users.id })
		.from(users)
		.where(and(eq(users.id, userId), eq(users.pinSet, true)))
		.get();

	return Boolean(row);
}
