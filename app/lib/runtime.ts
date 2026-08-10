import type { D1Database } from '@cloudflare/workers-types';
import { env as cloudflareEnv } from '../env';
import type { DeploymentStage } from './runtime-identity';

export type RuntimeEnv = {
  DB?: D1Database;
  DEPLOYMENT_STAGE?: DeploymentStage;
  PUBLIC_SITE_URL?: string;
  ADMIN_USER_ID?: string;
};

export function getRuntimeEnv() {
  return cloudflareEnv as RuntimeEnv;
}

export function getClientIp(request: Request) {
  return request.headers.get('CF-Connecting-IP')
    ?? request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()
    ?? 'unknown';
}
