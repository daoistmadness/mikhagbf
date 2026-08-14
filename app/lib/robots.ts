import { resolveSiteOrigin } from './site';

function buildRobotsLines(origin: string) {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /account',
    'Disallow: /admin',
    'Disallow: /api/',
    'Disallow: /backup',
    'Disallow: /dashboard',
    'Disallow: /export',
    'Disallow: /grids',
    'Disallow: /logout',
    'Disallow: /profile',
    'Disallow: /readiness',
    'Disallow: /recurring-tasks',
    'Disallow: /roster/',
    'Disallow: /sync-tool',
    'Disallow: /teams',
    'Disallow: /setups/manage',
    `Sitemap: ${origin}/sitemap.xml`
  ];
}

export function buildRobotsTxt(origin = 'https://gbfroster.mikuy.my.id') {
  return `${buildRobotsLines(resolveSiteOrigin(origin)).join('\n')}\n`;
}
