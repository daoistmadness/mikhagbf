export const CANONICAL_SITE_ORIGIN = 'https://gbfroster.mikuy.my.id';
export const PRODUCTION_WORKER_ORIGIN = 'https://gbf-account-manager-production.mikhailryu.workers.dev';

function isNonCanonicalOrigin(url: URL) {
  return url.hostname === 'localhost'
    || url.hostname === '127.0.0.1'
    || url.hostname === '::1'
    || url.hostname.endsWith('.workers.dev');
}

export function resolveSiteOrigin(configuredOrigin?: string): string {
  const configured = configuredOrigin?.trim() ?? '';
  try {
    const configuredUrl = new URL(configured);
    if (configuredUrl.protocol === 'http:' || configuredUrl.protocol === 'https:') {
      if (!isNonCanonicalOrigin(configuredUrl)) return configuredUrl.origin;
    }
  } catch {
    // Fall through to the production canonical origin for malformed or absent
    // runtime configuration. Never trust the incoming Host header here.
  }
  return CANONICAL_SITE_ORIGIN;
}

export function buildCanonicalUrl(pathname: string, configuredOrigin?: string): string {
  const parsed = new URL(pathname, CANONICAL_SITE_ORIGIN);
  parsed.search = '';
  parsed.hash = '';
  const path = parsed.pathname || '/';
  return new URL(path, `${resolveSiteOrigin(configuredOrigin)}/`).toString();
}
