import type { Page } from '@playwright/test';

export const E2E_BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:3000';

export function absoluteE2EUrl(path: string, page?: Page) {
  const pageUrl = page?.url();
  const baseUrl = pageUrl && /^https?:\/\//.test(pageUrl) ? pageUrl : E2E_BASE_URL;
  return new URL(path, baseUrl).toString();
}
