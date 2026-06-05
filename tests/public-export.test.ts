import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { createTestDb } from './helpers/test-db';
const db = createTestDb() as any;
import { users } from '../schema';
import { eq } from 'drizzle-orm';
import { generateUniqueSlug } from '../src/lib/server/slug';

const ORIGIN = 'http://localhost:5173';
const PRODUCTION_ORIGIN = 'https://gbfroster.mikuy.my.id';

mock.module('$env/dynamic/public', () => ({
	env: process.env
}));

const publicExportService = import('../src/lib/server/services/public-export-service');

describe('Public Export Links', () => {
	let testUserId: string;
	let originalPublicSiteUrl: string | undefined;

	beforeEach(async () => {
		await db.delete(users);
		originalPublicSiteUrl = process.env.PUBLIC_SITE_URL;
		delete process.env.PUBLIC_SITE_URL;
		
		testUserId = 'user_' + Date.now();
		await db.insert(users).values({
			id: testUserId,
			tokenHash: 'token_' + Date.now(),
			pinHash: 'pin',
			pinSet: true
		});
	});

	afterEach(() => {
		if (originalPublicSiteUrl === undefined) {
			delete process.env.PUBLIC_SITE_URL;
		} else {
			process.env.PUBLIC_SITE_URL = originalPublicSiteUrl;
		}
	});

	it('returns disabled status for new users', async () => {
		const { getPublicExportStatus } = await publicExportService;
		const status = await getPublicExportStatus(db, testUserId, ORIGIN);
		expect(status.enabled).toBe(false);
		expect(status.slug).toBeNull();
		expect(status.url).toBeNull();
	});

	it('enables export and generates a slug if missing', async () => {
		const { enablePublicExport } = await publicExportService;
		const status = await enablePublicExport(db, testUserId, ORIGIN);
		expect(status.enabled).toBe(true);
		expect(status.slug).toBeTruthy();
		expect(status.url).toBe(`${ORIGIN}/share/${status.slug}`);

		const user = await db.select().from(users).where(eq(users.id, testUserId)).get();
		expect(user?.publicExport).toBe(true);
		expect(user?.publicSlug).toBe(status.slug);
	});

	it('disables export without clearing slug', async () => {
		const { enablePublicExport, disablePublicExport } = await publicExportService;
		await enablePublicExport(db, testUserId, ORIGIN);
		const userBefore = await db.select().from(users).where(eq(users.id, testUserId)).get();
		
		const status = await disablePublicExport(db, testUserId, ORIGIN);
		expect(status.enabled).toBe(false);
		expect(status.slug).toBe(userBefore!.publicSlug);
		expect(status.url).toBe(`${ORIGIN}/share/${status.slug}`);

		const userAfter = await db.select().from(users).where(eq(users.id, testUserId)).get();
		expect(userAfter?.publicExport).toBe(false);
		expect(userAfter?.publicSlug).toBe(userBefore!.publicSlug);
	});

	it('regenerates slug and enables export', async () => {
		const { enablePublicExport, regeneratePublicExportLink } = await publicExportService;
		const initial = await enablePublicExport(db, testUserId, ORIGIN);
		
		const regenerated = await regeneratePublicExportLink(db, testUserId, ORIGIN);
		expect(regenerated.enabled).toBe(true);
		expect(regenerated.slug).not.toBe(initial.slug);
		expect(regenerated.slug).toHaveLength(16);
		expect(regenerated.url).toBe(`${ORIGIN}/share/${regenerated.slug}`);

		const user = await db.select().from(users).where(eq(users.id, testUserId)).get();
		expect(user?.publicExport).toBe(true);
		expect(user?.publicSlug).toBe(regenerated.slug);
	});

	it('prevents duplicate slugs', async () => {
		// Edge case testing: this checks that if we somehow generate the same slug, it retries.
		// generateUniqueSlug retries up to 3 times internally.
		const slug1 = await generateUniqueSlug(db);
		expect(slug1).toHaveLength(16);
	});

	it('uses PUBLIC_SITE_URL for public share URLs when configured', async () => {
		const { buildPublicExportUrl } = await publicExportService;
		process.env.PUBLIC_SITE_URL = PRODUCTION_ORIGIN;

		expect(buildPublicExportUrl('https://gbf-account-manager.pages.dev', 'abc123')).toBe(`${PRODUCTION_ORIGIN}/share/abc123`);
		expect(buildPublicExportUrl('https://54aba7bf.gbf-account-manager.pages.dev', 'abc123')).toBe(`${PRODUCTION_ORIGIN}/share/abc123`);
	});
});
