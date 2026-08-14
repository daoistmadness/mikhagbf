import handler, { createServerEntry } from '@tanstack/react-start/server-entry';
import { env } from './env';
import { buildCanonicalHostRedirect } from './lib/canonical-host';

function isStaticAssetRequest(request: Request): boolean {
  return new URL(request.url).pathname.startsWith('/assets/');
}

export default createServerEntry({
  async fetch(request, options) {
    const canonicalRedirect = buildCanonicalHostRedirect(request);
    if (canonicalRedirect) return canonicalRedirect;

    if (isStaticAssetRequest(request)) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status !== 404) return assetResponse;
    }

    return handler.fetch(request, options);
  }
});
