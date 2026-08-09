import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  recurringTaskCustomizations,
  recurringTaskStatuses,
  recurringTaskTemplates
} from '../../db/schema';
import type { recurringTaskFrequencies, recurringTaskPriorities } from '../../db/schema';
import type { AppDb } from '../auth';

export type RecurringFrequency = (typeof recurringTaskFrequencies)[number];
export type RecurringPriority = (typeof recurringTaskPriorities)[number];

const SOURCE_URL = 'https://gbf.wiki/Recurring_Tasks';

const defaults = [
  ['check-home-login-news', 'Check Home Page / login rewards / news', 'Review login rewards, announcements, and important home-page notices.', 'daily', 'general', 'high', null, 10],
  ['event-daily-missions', 'Complete current event daily missions', 'Clear active event dailies when the running event offers them.', 'daily', 'event', 'high', null, 20],
  ['host-progression-raids', 'Host progression raids', 'Use daily hosts on raids that still advance your current account goals.', 'daily', 'raid', 'high', null, 30],
  ['host-revans-raids', 'Host daily Revans progression raids', 'Host Siete, Mugen, Diaspora, Cosmos, Agastia, or Siegfried to farm materials for grid weapon awakenings.', 'daily', 'raid', 'high', 200, 35],
  ['host-proto-bahamut-impossible', 'Host Proto Bahamut Impossible', 'Optional daily host for a Gold Brick chance from the host chest.', 'daily', 'high_rank', 'medium', 101, 40],
  ['sandbox-aap-dump', 'Dump Sandbox AAP / Farm Lusters', 'Spend active AAP in Replicard Sandbox Zones to farm Evoker uncap materials and New World Foundation weapon progress.', 'daily', 'general', 'medium', 150, 45],
  ['host-ultimate-bahamut-impossible', 'Host Ultimate Bahamut Impossible', 'Optional daily host for a Gold Brick chance from the host chest.', 'daily', 'high_rank', 'medium', 130, 50],
  ['clear-six-dragon-advent', 'Clear Six-Dragon Advent solo quests', 'Farm Elemental Quartz when it is still useful for progression.', 'daily', 'high_rank', 'medium', 151, 60],
  ['perform-rupie-draws', 'Perform 100 Rupie Draws', 'Low-priority draw routine for Plus Marks and supplemental fodder.', 'daily', 'low_priority', 'low', null, 70],
  ['clear-clash-pro', 'Clear Clash Pro', 'Low-priority Pro clear that can be worthwhile for resource efficiency.', 'daily', 'pro_skip', 'low', null, 80],
  ['clear-magna-ii-pro', 'Clear Magna II Pro Skip', 'Clear the daily Magna II Pro skip for quick elemental anima and quartz.', 'daily', 'pro_skip', 'high', 120, 85],
  ['clear-angel-halo-pro', 'Clear Angel Halo Pro', 'Collect Eternals recruit and uncap materials.', 'daily', 'pro_skip', 'low', null, 90],
  ['clear-eternals-unlock-treasure-pro', 'Clear Eternals Unlock Treasure Pro', 'Collect Eternals recruit and uncap materials.', 'daily', 'pro_skip', 'low', null, 100],
  ['clear-coop-daily-missions', 'Clear Co-Op Daily Missions', 'Optional daily routine that eventually awards draw-ticket value.', 'daily', 'low_priority', 'optional', null, 110],
  ['weekly-skyscope', 'Clear Weekly Skyscope Missions', 'Review weekly Skyscope goals before reset.', 'weekly', 'skyscope', 'high', null, 210],
  ['weekly-pendant-caps', 'Monitor Renown / Prestige Pendant weekly limits', 'Track whether weekly pendant caps need attention.', 'weekly', 'shop_trade', 'medium', null, 220],
  ['weekly-fp-farming', 'Farm FP-eligible raids until weekly FP limit is capped', 'Rank 120+ is recommended before prioritizing this.', 'weekly', 'raid', 'medium', 120, 230],
  ['monthly-skyscope', 'Clear Monthly Skyscope Missions', 'Rank 120+ is needed for these, with Rank 150+ unlocking the full set.', 'monthly', 'skyscope', 'high', 120, 310],
  ['monthly-renown-trades', 'Monthly Renown Pendant trades', 'Review monthly Renown shop recommendations without forcing every item.', 'monthly', 'shop_trade', 'medium', null, 320],
  ['monthly-prestige-trades', 'Monthly Prestige Pendant trades', 'Review monthly Prestige shop recommendations.', 'monthly', 'shop_trade', 'medium', 100, 330],
  ['monthly-fp-shop-trades', 'Monthly FP shop trades', 'Rank 120+ is recommended before making this a routine priority.', 'monthly', 'shop_trade', 'medium', 120, 340],
  ['monthly-treasure-trade-elixirs-berries', 'Monthly Treasure Trade Half Elixirs / Soul Berries', 'Review the recurring Treasure Trade recovery-item exchange.', 'monthly', 'shop_trade', 'medium', null, 350],
  ['monthly-casino-trades', 'Monthly Casino trades', 'Track recommended recurring Casino shop purchases.', 'monthly', 'shop_trade', 'low', null, 360],
  ['monthly-skyleap-trades', 'Monthly SkyLeap Point Shop trades', 'Track recurring SkyLeap Point Shop purchases.', 'monthly', 'shop_trade', 'low', null, 370]
] as const;

export function getDailyPeriodKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getWeeklyPeriodKey(date = new Date()) {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = local.getDay() || 7;
  local.setDate(local.getDate() + 4 - day);
  const yearStart = new Date(local.getFullYear(), 0, 1);
  const week = Math.ceil((((local.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${local.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getMonthlyPeriodKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getPeriodKey(frequency: RecurringFrequency, date = new Date()) {
  if (frequency === 'daily') return getDailyPeriodKey(date);
  if (frequency === 'weekly') return getWeeklyPeriodKey(date);
  return getMonthlyPeriodKey(date);
}

export async function seedRecurringTaskTemplates(db: AppDb) {
  const now = Date.now();
  for (const [slug, title, description, frequency, category, priority, minRank, sortOrder] of defaults) {
    await db.insert(recurringTaskTemplates).values({
      slug,
      title,
      description,
      frequency,
      category,
      priority,
      minRank,
      sourceUrl: SOURCE_URL,
      isDefault: true,
      sortOrder,
      createdAt: now,
      updatedAt: now
    }).onConflictDoUpdate({
      target: recurringTaskTemplates.slug,
      set: { title, description, frequency, category, priority, minRank, sourceUrl: SOURCE_URL, isDefault: true, sortOrder, updatedAt: now }
    });
  }
}

export async function getRecurringTasks(db: AppDb, options?: {
  userId: string;
  frequency?: RecurringFrequency | 'all';
  includeDisabled?: boolean;
  periodKey?: string;
  now?: Date;
}) {
  const userId = options?.userId;
  if (!userId) throw new Error('userId is required for recurring tasks.');

  await seedRecurringTaskTemplates(db);
  const templates = await db.select().from(recurringTaskTemplates).orderBy(asc(recurringTaskTemplates.sortOrder), asc(recurringTaskTemplates.title));
  const templateIds = templates.map((template) => template.id);
  const now = options?.now ?? new Date();
  const relevantPeriodKeys = options?.periodKey
    ? [options.periodKey]
    : Array.from(new Set(templates.map((template) => getPeriodKey(template.frequency, now))));
  const [customizations, relevantStatuses] = templateIds.length === 0 ? [[], []] : await Promise.all([
    db.select().from(recurringTaskCustomizations).where(and(
      eq(recurringTaskCustomizations.userId, userId),
      inArray(recurringTaskCustomizations.templateId, templateIds)
    )),
    relevantPeriodKeys.length === 0
      ? Promise.resolve([])
      : db.select().from(recurringTaskStatuses).where(and(
        eq(recurringTaskStatuses.userId, userId),
        inArray(recurringTaskStatuses.templateId, templateIds),
        inArray(recurringTaskStatuses.periodKey, relevantPeriodKeys)
      ))
  ]);
  const customizationByTemplate = new Map(customizations.map((row) => [row.templateId, row]));
  const statusByTemplateAndPeriod = new Map(
    relevantStatuses.map((row) => [`${row.templateId}:${row.periodKey}`, row])
  );

  return templates
    .filter((template) => !options?.frequency || options.frequency === 'all' || template.frequency === options.frequency)
    .map((template) => {
      const customization = customizationByTemplate.get(template.id);
      const periodKey = options?.periodKey ?? getPeriodKey(template.frequency, now);
      const status = statusByTemplateAndPeriod.get(`${template.id}:${periodKey}`) ?? null;
      const isEnabled = customization?.isEnabled ?? true;
      return {
        ...template,
        is_enabled: isEnabled,
        effective_priority: customization?.customPriority ?? template.priority,
        custom_notes: customization?.customNotes ?? null,
        period_key: periodKey,
        status: status ? {
          id: status.id,
          is_completed: status.isCompleted,
          completed_at: status.completedAt,
          notes: status.notes,
          skipped: status.skipped,
          skip_reason: status.skipReason
        } : {
          id: null,
          is_completed: false,
          completed_at: null,
          notes: null,
          skipped: false,
          skip_reason: null
        }
      };
    })
    .filter((task) => options?.includeDisabled || task.is_enabled);
}

export async function upsertRecurringStatus(db: AppDb, userId: string, templateId: number, periodKey: string, values: {
  isCompleted?: boolean;
  completedAt?: number | null;
  skipped?: boolean;
  skipReason?: string | null;
}) {
  const now = Date.now();
  const existing = await db.select().from(recurringTaskStatuses).where(and(
    eq(recurringTaskStatuses.userId, userId),
    eq(recurringTaskStatuses.templateId, templateId),
    eq(recurringTaskStatuses.periodKey, periodKey)
  )).limit(1);

  if (existing.length > 0) {
    const [row] = await db.update(recurringTaskStatuses).set({ ...values, updatedAt: now }).where(eq(recurringTaskStatuses.id, existing[0].id)).returning();
    return row;
  }

  const [row] = await db.insert(recurringTaskStatuses).values({
    userId,
    templateId,
    periodKey,
    isCompleted: values.isCompleted ?? false,
    completedAt: values.completedAt ?? null,
    skipped: values.skipped ?? false,
    skipReason: values.skipReason ?? null,
    createdAt: now,
    updatedAt: now
  }).returning();
  return row;
}
