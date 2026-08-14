import { buildCanonicalUrl } from './site';

export type SeoHeadOptions = {
  title: string;
  description: string;
  pathname: string;
  indexable?: boolean;
  type?: 'website' | 'article';
};

/** Build the shared document metadata for public and explicitly noindex pages. */
export function buildSeoHead({
  title,
  description,
  pathname,
  indexable = true,
  type = 'website'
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
    links: [{ rel: 'canonical', href: canonical }]
  };
}
