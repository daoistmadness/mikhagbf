export type StructuredLogFields = Record<string, string | number | boolean | null | undefined>;

export function getRequestId(request: Request) {
  return request.headers.get('CF-Ray') ?? request.headers.get('X-Request-ID') ?? crypto.randomUUID();
}

export function inferStage(publicSiteUrl: string | undefined) {
  if (!publicSiteUrl) return 'unknown';
  try {
    const hostname = new URL(publicSiteUrl).hostname;
    if (hostname === 'gbfroster.mikuy.my.id') return 'production';
    if (hostname.includes('staging')) return 'staging';
    return 'local';
  } catch {
    return 'unknown';
  }
}

export function logStructuredEvent(event: string, fields: StructuredLogFields = {}) {
  console.error(JSON.stringify({ event, ...fields }));
}
