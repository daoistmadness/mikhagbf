import { describe, expect, test } from 'bun:test';
import { buildSeoHead } from '../app/lib/seo';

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
});
