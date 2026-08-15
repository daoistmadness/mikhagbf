// [app/lib/runtime.ts]
// [Runtime environment binding access and client IP helper derived from Alchemy WebsiteEnv]
// [Tech Stack: TanStack Start / Cloudflare Workers / Alchemy v2]

import type { WebsiteEnv } from '../../alchemy.run';
import { env as cloudflareEnv } from '../env';

export type RuntimeEnv = WebsiteEnv;

export function getRuntimeEnv(): RuntimeEnv {
  return cloudflareEnv;
}

export function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP')
    ?? request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()
    ?? 'unknown';
}
