import { createFileRoute } from '@tanstack/react-router';
import { getRuntimeEnv } from '../lib/runtime';
import { buildRobotsTxt } from '../lib/robots';

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: async () => new Response(buildRobotsTxt(getRuntimeEnv().PUBLIC_SITE_URL), {
        headers: { 'content-type': 'text/plain; charset=utf-8' }
      })
    }
  }
});
