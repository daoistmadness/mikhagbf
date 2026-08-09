import { getRuntimeEnv } from './runtime';

export function resolveSiteOrigin(currentOrigin: string): string {
  const configured = getRuntimeEnv().PUBLIC_SITE_URL?.trim() ?? '';
  if (!configured) return currentOrigin;
  try {
    return new URL(configured).origin;
  } catch {
    return currentOrigin;
  }
}

export function buildCanonicalUrl(pathname: string, currentOrigin: string): string {
  return new URL(pathname, resolveSiteOrigin(currentOrigin)).toString();
}
