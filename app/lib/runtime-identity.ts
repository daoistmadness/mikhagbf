export const DEPLOYMENT_STAGES = ['local', 'e2e', 'staging', 'production'] as const;
export type DeploymentStage = (typeof DEPLOYMENT_STAGES)[number];

export const STAGE_PUBLIC_SITE_URLS: Record<DeploymentStage, string> = {
  local: 'http://localhost:3000',
  e2e: 'http://127.0.0.1:3000',
  staging: 'https://gbf-account-manager-staging.mikhailryu.workers.dev',
  production: 'https://gbfroster.mikuy.my.id'
};

export function isDeploymentStage(value: unknown): value is DeploymentStage {
  return typeof value === 'string' && DEPLOYMENT_STAGES.includes(value as DeploymentStage);
}

export function inferStage(publicSiteUrl: string | undefined): DeploymentStage | 'unknown' {
  if (!publicSiteUrl) return 'unknown';
  try {
    const hostname = new URL(publicSiteUrl).hostname;
    if (hostname === 'gbfroster.mikuy.my.id' || hostname === 'gbf-account-manager-production.mikhailryu.workers.dev') return 'production';
    if (hostname.includes('staging')) return 'staging';
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost')) return 'local';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export function resolveDeploymentStage(configuredStage: unknown, publicSiteUrl: string | undefined) {
  if (isDeploymentStage(configuredStage)) return configuredStage;
  return inferStage(publicSiteUrl);
}

export function isRuntimeIdentityValid(stage: DeploymentStage, publicSiteUrl: string | undefined) {
  if (!publicSiteUrl) return false;

  try {
    const url = new URL(publicSiteUrl);
    if (stage === 'local' || stage === 'e2e') {
      return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname.endsWith('.localhost'));
    }
    return url.origin === STAGE_PUBLIC_SITE_URLS[stage];
  } catch {
    return false;
  }
}
