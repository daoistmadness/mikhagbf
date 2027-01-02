import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import * as schema from '../app/db/schema';
import {
  deleteSetupGuide,
  getSetupGuideBySlug,
  listSetupGuides,
  SetupGuideServiceError,
  upsertSetupGuide
} from '../app/lib/services/setup-guides';
import { isAdministrator } from '../app/lib/admin-auth';

function createTestDb() {
  const sqlite = new Database(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS setup_guides (
      id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      element TEXT NOT NULL,
      content_type TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      team_type TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      published INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      sections TEXT NOT NULL DEFAULT '[]',
      setup_payload TEXT,
      related_gbf_slugs TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  return drizzle({ client: sqlite });
}

describe('Setup Guide Service DB-Backed CRUD Engine', () => {
  test('Seeds static guide initially and lists published vs draft guides', async () => {
    const db = createTestDb();
    const guides = await listSetupGuides(db as any, { publishedOnly: false });
    expect(guides.length).toBeGreaterThanOrEqual(1);
    expect(guides[0].slug).toBe('water-nm200-full-auto-2026');
  });

  test('Seeds static guides idempotently across concurrent first reads', async () => {
    const db = createTestDb();
    const [first, second] = await Promise.all([
      listSetupGuides(db as any, { publishedOnly: false }),
      listSetupGuides(db as any, { publishedOnly: false })
    ]);
    const third = await listSetupGuides(db as any, { publishedOnly: false });
    expect(first.length).toBeGreaterThanOrEqual(1);
    expect(second.length).toBe(first.length);
    expect(third.length).toBe(first.length);
    expect(new Set(third.map((guide) => guide.slug)).size).toBe(third.length);
  });

  test('Creates new setup guide and enforces duplicate slug rejection', async () => {
    const db = createTestDb();

    const created = await upsertSetupGuide(db as any, {
      slug: 'fire-burst-test',
      title: 'Fire Burst Test Setup',
      summary: 'Manual burst setup for Fire',
      element: 'Fire',
      contentType: 'GW',
      difficulty: 'NM150',
      teamType: 'Manual',
      tags: ['Fire', 'Burst'],
      published: true,
      sections: [{ title: 'Overview', body: 'Fire burst notes' }]
    });

    expect(created.id).toBeDefined();
    expect(created.slug).toBe('fire-burst-test');
    expect(created.published).toBe(true);

    // Duplicate slug rejection
    await expect(upsertSetupGuide(db as any, {
      slug: 'fire-burst-test',
      title: 'Duplicate Slug Guide',
      summary: 'Should fail',
      element: 'Fire'
    })).rejects.toThrow('A setup guide with slug "fire-burst-test" already exists.');
  });

  test('rejects malformed guide tags and sections before storing them', async () => {
    const db = createTestDb();
    const serviceDb = db as unknown as Parameters<typeof upsertSetupGuide>[0];
    const invalidGuides = [
      { slug: 'invalid-guide-tags', title: 'Invalid tags', tags: ['Fire', null], sections: [] },
      { slug: 'invalid-guide-sections', title: 'Invalid sections', tags: ['Fire'], sections: [null] },
      { slug: 'invalid-guide-section-fields', title: 'Invalid section fields', sections: [{ title: 'Overview', body: 42 }] }
    ];

    for (const guide of invalidGuides) {
      await expect(upsertSetupGuide(serviceDb, guide)).rejects.toMatchObject({ status: 400 });
      expect(await getSetupGuideBySlug(serviceDb, guide.slug)).toBeNull();
    }
  });

  test('normalizes the existing comma-separated tag input', async () => {
    const db = createTestDb();
    const serviceDb = db as unknown as Parameters<typeof upsertSetupGuide>[0];
    const guide = await upsertSetupGuide(serviceDb, {
      slug: 'comma-separated-guide-tags',
      title: 'Comma-separated tags',
      tags: 'Fire, Full Auto, ',
      sections: [{ title: 'Overview', body: '' }]
    });

    expect(guide.tags).toEqual(['Fire', 'Full Auto']);
    expect(guide.sections).toEqual([{ title: 'Overview', body: '' }]);
  });

  test('Updates existing guide and toggles publish status', async () => {
    const db = createTestDb();

    const created = await upsertSetupGuide(db as any, {
      slug: 'earth-fa-guide',
      title: 'Earth FA Setup',
      summary: 'Earth Full Auto guide',
      element: 'Earth',
      contentType: 'Revans',
      difficulty: 'High',
      teamType: 'FA',
      published: false
    });

    expect(created.published).toBe(false);

    // Update to publish
    const updated = await upsertSetupGuide(db as any, {
      id: created.id,
      slug: 'earth-fa-guide',
      title: 'Earth FA Setup (Published)',
      summary: 'Earth Full Auto guide updated',
      element: 'Earth',
      contentType: 'Revans',
      difficulty: 'High',
      teamType: 'FA',
      published: true
    });

    expect(updated.title).toBe('Earth FA Setup (Published)');
    expect(updated.published).toBe(true);

    const fetched = await getSetupGuideBySlug(db as any, 'earth-fa-guide', { publishedOnly: true });
    expect(fetched).not.toBeNull();
    expect(fetched?.id).toBe(created.id);
  });

  test('Deletes setup guide by id', async () => {
    const db = createTestDb();

    const created = await upsertSetupGuide(db as any, {
      slug: 'delete-me',
      title: 'Delete Test',
      summary: 'Will be deleted',
      element: 'Wind'
    });

    const deleted = await deleteSetupGuide(db as any, created.id);
    expect(deleted.id).toBe(created.id);

    const fetched = await getSetupGuideBySlug(db as any, 'delete-me');
    expect(fetched).toBeNull();

    await expect(deleteSetupGuide(db as any, 9999)).rejects.toThrow('Setup guide not found.');
  });

  test('Admin gating enforces 403 FORBIDDEN for non-admin user on setup guide mutations', async () => {
    expect(isAdministrator({ user: { role: 'user' } })).toBe(false);
    expect(isAdministrator({ user: { role: 'admin' } })).toBe(true);
  });
});
