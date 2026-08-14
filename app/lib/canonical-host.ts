import { CANONICAL_SITE_ORIGIN, PRODUCTION_WORKER_ORIGIN } from './site';

function isPublicSeoPath(pathname: string) {
  return pathname === '/'
    || pathname === '/landing'
    || pathname === '/login'
    || pathname === '/welcome'
    || pathname === '/gbf'
    || pathname.startsWith('/gbf/')
    || pathname === '/setups'
    || pathname.startsWith('/setups/')
    || pathname === '/share'
    || pathname.startsWith('/share/')
    || pathname === '/robots.txt'
    || pathname === '/sitemap.xml';
}

/**
 * Keep the production workers.dev hostname useful for APIs and diagnostics,
 * but prevent public document routes from becoming a second search origin.
 */
export function buildCanonicalHostRedirect(request: Request): Response | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== PRODUCTION_WORKER_ORIGIN || !isPublicSeoPath(requestUrl.pathname)) {
    return null;
  }

  const targetPath = requestUrl.pathname === '/landing' ? '/' : requestUrl.pathname;
  const target = new URL(targetPath, `${CANONICAL_SITE_ORIGIN}/`);
  target.search = requestUrl.search;

  return new Response(null, {
    status: 308,
    headers: {
      location: target.toString(),
      'cache-control': 'public, max-age=300'
    }
  });
}
