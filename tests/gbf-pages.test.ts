import { describe, expect, test } from 'bun:test';
import { gbfPages, getGbfPage, resolveGbfPages } from '../app/lib/content/gbf-pages';
import { getPublicRelatedGbfSlugs, getPublishedSetupGuide } from '../app/lib/content/setup-guides';

describe('public Planning Library content', () => {
  test('contains the approved nine guide resources with distinct substantive intros', () => {
    const pages = Object.values(gbfPages);
    expect(pages).toHaveLength(9);
    expect(new Set(pages.map((page) => page.intro)).size).toBe(pages.length);
    expect(pages.every((page) => page.indexable !== false)).toBe(true);
    expect(pages.every((page) => page.sections.length >= 3)).toBe(true);
    expect(getGbfPage('missing-guide')).toBeNull();
  });

  test('does not resolve inherited object properties as public pages', () => {
    expect(getGbfPage('constructor')).toBeNull();
    expect(getGbfPage('__proto__')).toBeNull();
    expect(resolveGbfPages(['constructor', '__proto__'])).toEqual([]);
  });

  test('grounds the specialist resources in current application contracts', () => {
    expect(getGbfPage('weapon-grid-planner')?.sections.map((section) => section.content).join('\n')).toMatch(/Basic \+ Extra/);
    expect(getGbfPage('weapon-grid-planner')?.sections.map((section) => section.content).join('\n')).toMatch(/excludes Mainhand/i);
    expect(getGbfPage('ai-roster-analysis-export')?.sections.map((section) => section.content).join('\n')).toContain('schema_version 2.2.0');
    expect(getGbfPage('daily-weekly-checklist')?.sections.map((section) => section.content).join('\n')).toMatch(/period key/i);
    expect(getGbfPage('team-planner')?.sections.map((section) => section.content).join('\n')).toMatch(/linked grid/i);
  });

  test('both note pages provide usable copyable templates and field explanations', () => {
    for (const slug of ['grid-notes-template', 'team-notes-template']) {
      const page = getGbfPage(slug);
      expect(page?.template?.markdown.length).toBeGreaterThan(500);
      expect(page?.template?.fields.length).toBeGreaterThanOrEqual(5);
      expect(page?.template?.markdown).toContain('Failure conditions');
      expect(page?.template?.markdown).not.toContain('real user');
    }
  });

  test('resolves only explicit public relationships and ignores broken targets', () => {
    const setup = getPublishedSetupGuide('water-nm200-full-auto-2026');
    expect(setup).not.toBeNull();
    expect(getPublicRelatedGbfSlugs(setup!)).toEqual(['unite-and-fight-planner', 'weapon-grid-planner', 'team-planner']);
    expect(resolveGbfPages(['team-planner', 'missing-guide', 'team-planner']).map((page) => page.slug)).toEqual(['team-planner', 'missing-guide'].filter((slug) => slug !== 'missing-guide'));
    expect(resolveGbfPages(['missing-guide'])).toEqual([]);
  });
});
