import { buildCanonicalUrl } from './site';

export type JsonLdListItem = {
  pathname: string;
  name: string;
};

export type SeoHeadOptions = {
  title: string;
  description: string;
  pathname: string;
  indexable?: boolean;
  type?: 'website' | 'article';
  structuredData?: unknown;
};

/** Serialize controlled structured data without allowing HTML to terminate the script element. */
export function serializeJsonLd(value: unknown) {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new Error('Structured data must be JSON serializable.');
  return serialized
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildJsonLdScript(value: unknown) {
  return { type: 'application/ld+json', children: serializeJsonLd(value) } as const;
}

export function buildWebSiteJsonLd({ name, description }: { name: string; description: string }) {
  const url = buildCanonicalUrl('/');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${url}#website`,
    url,
    name,
    description,
    inLanguage: 'en'
  };
}

export function buildCollectionPageJsonLd({ pathname, name, description, items }: { pathname: string; name: string; description: string; items: JsonLdListItem[] }) {
  const url = buildCanonicalUrl(pathname);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#collection`,
    url,
    name,
    description,
    mainEntity: {
      '@type': 'ItemList',
      '@id': `${url}#item-list`,
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        item: buildCanonicalUrl(item.pathname)
      }))
    }
  };
}

export function buildBreadcrumbJsonLd(items: JsonLdListItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: buildCanonicalUrl(item.pathname)
    }))
  };
}

/** Build the shared document metadata for public and explicitly noindex pages. */
export function buildSeoHead({
  title,
  description,
  pathname,
  indexable = true,
  type = 'website',
  structuredData
}: SeoHeadOptions) {
  const canonical = buildCanonicalUrl(pathname);
  const image = buildCanonicalUrl('/og-image.png');
  const robots = indexable ? 'index, follow' : 'noindex, nofollow';

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { name: 'robots', content: robots },
      { property: 'og:type', content: type },
      { property: 'og:site_name', content: 'Mikhagbf Roster Manager' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
      { property: 'og:image', content: image },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: image }
    ],
    links: [{ rel: 'canonical', href: canonical }],
    ...(structuredData === undefined ? {} : { scripts: [buildJsonLdScript(structuredData)] })
  };
}
