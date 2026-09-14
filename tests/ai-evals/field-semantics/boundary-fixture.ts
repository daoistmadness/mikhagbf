import { balancedAccountFixture } from '../fixtures/sanitized-accounts';
import type { AccountExport } from '../types';

/**
 * Sanitized shape-coverage fixture for serializer branches that are intentionally
 * empty in the regular evaluation accounts. Values mirror the production export
 * builders; they are not production user data.
 */
export function createFieldSemanticsBoundaryFixture(): AccountExport {
  const fixture = structuredClone(balancedAccountFixture);
  fixture.characters[0].wiki_details = { source: 'sanitized-shape-only' };
  fixture.sandbox_zones = [{ name: 'Synthetic Zone', element: 'Fire', unlocked: false, boss_cleared: false, host_materials_farmed: false }];
  fixture.proud_quests = [{ name: 'Synthetic Proud Quest', cleared: false }];
  fixture.readiness_summary.ai_export_checks = [{ key: 'syntheticCheck', label: 'Synthetic readiness check', ready: false, fixHref: '/synthetic' }];
  fixture.recurring_tasks.daily = [{
    id: 1,
    slug: 'synthetic-task',
    title: 'Synthetic task',
    description: 'Sanitized serializer shape coverage.',
    frequency: 'daily',
    category: 'general',
    priority: 'high',
    minRank: null,
    sourceUrl: 'https://example.invalid/synthetic',
    isDefault: true,
    sortOrder: 1,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    is_enabled: true,
    effective_priority: 'high',
    custom_notes: null,
    period_key: '2023-11-14',
    status: { id: null, is_completed: false, completed_at: null, notes: null, skipped: false, skip_reason: null }
  }];
  return fixture;
}
