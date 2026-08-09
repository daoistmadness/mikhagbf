import { env } from '$env/dynamic/public';

// Prefer an explicitly configured public site URL when present.
// Fall back to the current request origin so local development keeps working.
export function resolveSiteOrigin(currentOrigin: string): string {
	const configured = env.PUBLIC_SITE_URL?.trim() ?? '';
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
