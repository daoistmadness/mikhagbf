/**
 * Page-level route policy. API handlers still authenticate independently; this
 * policy prevents private route loaders and document rendering from starting
 * for anonymous visitors.
 */
const PUBLIC_EXACT_PATHS = new Set([
  '/',
  '/landing',
  '/login',
  '/welcome',
  '/gbf',
  '/setups',
  // Legacy architectural proof routes; they are test harnesses, not product UX.
  '/login-test',
  '/protected-test',
  '/robots.txt',
  '/sitemap.xml',
  '/favicon.ico'
]);

const PUBLIC_PREFIXES = ['/assets/', '/gbf/', '/setups/', '/share/'];

export function isPublicPagePath(pathname: string) {
  if (PUBLIC_EXACT_PATHS.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) && pathname !== '/setups/manage';
}

export function isAuthenticationEntryPath(pathname: string) {
  return pathname === '/login' || pathname === '/welcome';
}

/** Accept only an application-relative path and reject open-redirect variants. */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return '/';
  if (/[\u0000-\u001f\u007f\\]/.test(value) || !value.startsWith('/') || value.startsWith('//')) return '/';

  try {
    const parsed = new URL(value, 'https://mikhagbf.invalid');
    if (parsed.origin !== 'https://mikhagbf.invalid') return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

export function authEntryHref(next: unknown) {
  const safe = safeReturnPath(next);
  return safe === '/' ? '/' : `/?next=${encodeURIComponent(safe)}`;
}

export function loginHref(next: unknown) {
  const safe = safeReturnPath(next);
  return safe === '/' ? '/login' : `/login?next=${encodeURIComponent(safe)}`;
}

export function welcomeHref(next: unknown) {
  const safe = safeReturnPath(next);
  return safe === '/' ? '/welcome' : `/welcome?next=${encodeURIComponent(safe)}`;
}

export function postAuthPath(next: unknown) {
  const safe = safeReturnPath(next);
  return safe === '/' ? '/dashboard' : safe;
}

export function currentPath(pathname: string, search = '') {
  return safeReturnPath(`${pathname}${search}`);
}
