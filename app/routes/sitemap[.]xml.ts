import { createFileRoute } from '@tanstack/react-router';
import { buildCanonicalUrl } from '../lib/site';
import { gbfPages } from '../lib/content/gbf-pages';
import { listPublishedSetupGuides } from '../lib/content/setup-guides';
const routes = ['/landing', '/login', '/welcome', '/gbf', ...Object.keys(gbfPages).map((slug) => `/gbf/${slug}`), '/setups', ...listPublishedSetupGuides().map((guide) => `/setups/${guide.slug}`)];
function escapeXml(value: string) { return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }
export const Route = createFileRoute('/sitemap.xml')({ server: { handlers: { GET: async ({ request }) => { const origin = new URL(request.url).origin; const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map((route) => `  <url><loc>${escapeXml(buildCanonicalUrl(route, origin))}</loc></url>`).join('\n')}\n</urlset>`; return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } }); } } } });
