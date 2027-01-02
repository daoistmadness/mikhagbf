export const DEPLOYMENT_STAGES = ['local', 'e2e', 'staging', 'production'] as const;
export type DeploymentStage = (typeof DEPLOYMENT_STAGES)[number];
export type EphemeralCloudTestStage = `alchemy-test-${string}` | `ci-${string}` | `pr-${string}`;
export type DedicatedCloudTestStage = `alchemy-test-${string}` | `ci-${string}`;
export type RuntimeStage = DeploymentStage | EphemeralCloudTestStage;

const DEDICATED_CLOUD_TEST_STAGE_PATTERNS = [
  /^alchemy-test-[a-z0-9][a-z0-9-]{7,31}$/,
  /^ci-[a-z0-9][a-z0-9-]{7,39}$/
] as const;

const EPHEMERAL_STAGE_PATTERNS = [
  ...DEDICATED_CLOUD_TEST_STAGE_PATTERNS,
  /^pr-[1-9][0-9]*$/,
  /^pr-[1-9][0-9]*-[a-z0-9][a-z0-9-]{7,31}$/
] as const;

export const STAGE_PUBLIC_SITE_URLS: Record<DeploymentStage, string> = {
  local: 'http://localhost:3000',
  e2e: 'http://127.0.0.1:3000',
  staging: 'https://gbf-account-manager-staging.mikhailryu.workers.dev',
  production: 'https://gbfroster.mikuy.my.id'
};

export function isDeploymentStage(value: unknown): value is DeploymentStage {
  return typeof value === 'string' && DEPLOYMENT_STAGES.includes(value as DeploymentStage);
}

export function isEphemeralCloudTestStage(value: unknown): value is EphemeralCloudTestStage {
  return typeof value === 'string'
    && value.length <= 48
    && EPHEMERAL_STAGE_PATTERNS.some((pattern) => pattern.test(value));
}

export function isDedicatedCloudTestStage(value: unknown): value is DedicatedCloudTestStage {
  return typeof value === 'string'
    && value.length <= 48
    && DEDICATED_CLOUD_TEST_STAGE_PATTERNS.some((pattern) => pattern.test(value));
}

export function shouldUseLocalAlchemyState(
  stage: string | undefined,
  cloudTestStage: string | undefined,
  cloudflareApiToken: string | undefined
) {
  if (isEphemeralCloudTestStage(cloudTestStage ?? '')) return true;
  if (stage === 'staging') return false;
  return stage === 'local'
    || stage === 'e2e'
    || !cloudflareApiToken
    || cloudflareApiToken === 'local-placeholder';
}

export function isRuntimeStage(value: unknown): value is RuntimeStage {
  return isDeploymentStage(value) || isEphemeralCloudTestStage(value);
}

export function classifyRuntimeStage(value: unknown) {
  return {
    stage: isRuntimeStage(value) ? value : 'unknown',
    isProduction: value === 'production',
    isStaging: value === 'staging',
    isLocal: value === 'local',
    isE2E: value === 'e2e',
    isEphemeralCloudTest: isEphemeralCloudTestStage(value)
  } as const;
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

export function resolveDeploymentStage(configuredStage: unknown, publicSiteUrl: string | undefined): RuntimeStage | 'unknown' {
  if (isRuntimeStage(configuredStage)) return configuredStage;
  return inferStage(publicSiteUrl);
}

export function isRuntimeIdentityValid(stage: RuntimeStage, publicSiteUrl: string | undefined, requestUrl?: string) {
  if (isEphemeralCloudTestStage(stage)) {
    if (!requestUrl) return false;
    try {
      const url = new URL(requestUrl);
      return url.protocol === 'https:'
        && url.hostname === `gbf-account-manager-${stage}.mikhailryu.workers.dev`;
    } catch {
      return false;
    }
  }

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
