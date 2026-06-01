import { eq } from 'drizzle-orm';
import { users } from '../../../schema';
import type { AppDb } from '$lib/db';

const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SLUG_LENGTH = 16;

export function generatePublicSlug(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(SLUG_LENGTH));
	return Array.from(bytes)
		.map((b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length])
		.join('');
}

export async function generateUniqueSlug(db: AppDb): Promise<string> {
	for (let attempt = 0; attempt < 3; attempt++) {
		const slug = generatePublicSlug();
		const existing = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.publicSlug, slug))
			.get();
		if (!existing) return slug;
	}
	throw new Error('Failed to generate unique slug after 3 attempts');
}
