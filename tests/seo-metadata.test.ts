import { describe, expect, test } from 'bun:test';
import { buildBreadcrumbJsonLd, buildCollectionPageJsonLd, buildSeoHead, buildWebSiteJsonLd, serializeJsonLd } from '../app/lib/seo';

describe('shared SEO metadata', () => {
  test('builds canonical, social, and indexable metadata for a public guide', () => {
    const head = buildSeoHead({
      title: 'Weapon Grid Planner | Mikhagbf',
      description: 'Plan mainhand, basic, and extra weapon slots.',
      pathname: '/gbf/weapon-grid-planner',
      type: 'article'
    });
    const meta = head.meta as unknown as Array<Record<string, string>>;

    expect(head.links).toEqual([{ rel: 'canonical', href: 'https://gbfroster.mikuy.my.id/gbf/weapon-grid-planner' }]);
    expect(meta).toContainEqual({ name: 'robots', content: 'index, follow' });
    expect(meta).toContainEqual({ property: 'og:url', content: 'https://gbfroster.mikuy.my.id/gbf/weapon-grid-planner' });
    expect(meta).toContainEqual({ property: 'og:type', content: 'article' });
    expect(meta).toContainEqual({ name: 'twitter:card', content: 'summary_large_image' });
    expect(meta.every((item) => !Object.values(item).some((value) => value.includes('workers.dev')))).toBe(true);
  });

  test('marks utility pages noindex while keeping metadata internally complete', () => {
    const head = buildSeoHead({
      title: 'Log in | Mikhagbf Private Workspace',
      description: 'Private workspace entry.',
      pathname: '/login',
      indexable: false
    });
    const meta = head.meta as unknown as Array<Record<string, string>>;

    expect(meta).toContainEqual({ name: 'robots', content: 'noindex, nofollow' });
    expect(meta).toContainEqual({ property: 'og:url', content: 'https://gbfroster.mikuy.my.id/login' });
    expect(meta).toContainEqual({ property: 'og:image', content: 'https://gbfroster.mikuy.my.id/og-image.png' });
  });

  test('builds public-only collection and breadcrumb JSON-LD with canonical URLs', () => {
    const collection = buildCollectionPageJsonLd({
      pathname: '/gbf',
      name: 'Planning Library',
      description: 'Public guides.',
      items: [{ pathname: '/gbf/roster-planner', name: 'Roster Planner' }]
    });
    const breadcrumb = buildBreadcrumbJsonLd([
      { pathname: '/', name: 'Home' },
      { pathname: '/gbf', name: 'Planning Library' },
      { pathname: '/gbf/roster-planner', name: 'Roster Planner' }
    ]);

    expect(collection['@type']).toBe('CollectionPage');
    expect(collection.mainEntity.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Roster Planner', item: 'https://gbfroster.mikuy.my.id/gbf/roster-planner' }
    ]);
    expect(breadcrumb.itemListElement.at(-1)?.item).toBe('https://gbfroster.mikuy.my.id/gbf/roster-planner');
    expect(JSON.stringify({ collection, breadcrumb })).not.toContain('workers.dev');
  });

  test('serializes JSON-LD safely and the homepage uses WebSite schema', () => {
    const serialized = serializeJsonLd({ value: '</script><script>alert(1)</script>' });
    expect(serialized).not.toContain('</script>');
    expect(serialized).toContain('\\u003c/script\\u003e');

    const head = buildSeoHead({
      title: 'Mikhagbf',
      description: 'Public homepage.',
      pathname: '/',
      structuredData: buildWebSiteJsonLd({ name: 'Mikhagbf Roster Manager', description: 'Public homepage.' })
    });
    const script = (head.scripts as unknown as Array<{ type: string; children: string }>)[0];
    expect(script.type).toBe('application/ld+json');
    expect(JSON.parse(script.children)['@type']).toBe('WebSite');
    expect(JSON.parse(script.children).url).toBe('https://gbfroster.mikuy.my.id/');
  });
});
