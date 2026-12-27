import { and, eq } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { users } from '../../db/schema';
import { generateUniqueSlug } from '../slug';

export type PublicExportStatus = {
	enabled: boolean;
	slug: string | null;
	url: string | null;
};

export async function resolvePublicExportUserId(db: AppDb, slug: string) {
	const user = await db
		.select({ id: users.id })
		.from(users)
		.where(and(eq(users.publicSlug, slug), eq(users.publicExport, true)))
		.get();

	return user?.id ?? null;
}

export function buildPublicExportUrl(origin: string, slug: string | null, configuredOrigin = origin): string | null {
	if (!slug) return null;
	return `${configuredOrigin}/share/${slug}`;
}

export async function getPublicExportStatus(db: AppDb, userId: string, origin: string, configuredOrigin = origin): Promise<PublicExportStatus> {
	const user = await db.select({ publicSlug: users.publicSlug, publicExport: users.publicExport }).from(users).where(eq(users.id, userId)).get();
	if (!user) {
		return { enabled: false, slug: null, url: null };
	}

	const enabled = Boolean(user.publicExport);
	return {
		enabled,
		slug: user.publicSlug,
		url: buildPublicExportUrl(origin, user.publicSlug, configuredOrigin)
	};
}

export async function enablePublicExport(db: AppDb, userId: string, origin: string, configuredOrigin = origin): Promise<PublicExportStatus> {
	const user = await db.select({ publicSlug: users.publicSlug }).from(users).where(eq(users.id, userId)).get();
	if (!user) throw new Error('User not found');

	let { publicSlug } = user;
	if (!publicSlug) {
		publicSlug = await generateUniqueSlug(db);
	}

	await db.update(users).set({ publicSlug, publicExport: true, updatedAt: Date.now() }).where(eq(users.id, userId));

	return {
		enabled: true,
		slug: publicSlug,
		url: buildPublicExportUrl(origin, publicSlug, configuredOrigin)
	};
}

export async function disablePublicExport(db: AppDb, userId: string, origin: string, configuredOrigin = origin): Promise<PublicExportStatus> {
	await db.update(users).set({ publicExport: false, updatedAt: Date.now() }).where(eq(users.id, userId));
	return getPublicExportStatus(db, userId, origin, configuredOrigin);
}

export async function regeneratePublicExportLink(db: AppDb, userId: string, origin: string, configuredOrigin = origin): Promise<PublicExportStatus> {
	const publicSlug = await generateUniqueSlug(db);
	await db.update(users).set({ publicSlug, publicExport: true, updatedAt: Date.now() }).where(eq(users.id, userId));

	return {
		enabled: true,
		slug: publicSlug,
		url: buildPublicExportUrl(origin, publicSlug, configuredOrigin)
	};
}
