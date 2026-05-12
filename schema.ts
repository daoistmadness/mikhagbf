import { sql } from 'drizzle-orm';
import { check, integer, index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const elements = [
  'Fire',
  'Water',
  'Earth',
  'Wind',
  'Light',
  'Dark',
  'Any'
] as const;

export const characterVersions = [
  'Standard',
  'Grand',
  'Eternal',
  'Evoker',
  'Summer',
  'Yukata',
  '4 Saints',
  '12 Generals',
  'Fantasy',
  'Collab'
] as const;

export const weaponTypes = [
  'Sword',
  'Dagger',
  'Spear',
  'Axe',
  'Staff',
  'Bow',
  'Harp',
  'Katana',
  'Gun',
  'Melee'
] as const;

export const weaponSeries = [
  'Omega',
  'Primal',
  'Dark Opus',
  'Ultima',
  'Bahamut',
  'Revans',
  'Exo',
  'CCW',
  'Other'
] as const;

export const awakeningTypes = ['None', 'Attack', 'Defense', 'Special'] as const;

export const summonSeries = [
  'Omega',
  'Primal',
  'Providence',
  'Genesis',
  'Archangel',
  'Six Dragons',
  'Dynamis',
  'Other'
] as const;

export const gridWeaponSlotTypes = ['mainhand', 'basic', 'extra'] as const;
export const gridSummonSlotTypes = ['main', 'friend', 'sub', 'sub_aura'] as const;
export const teamTypes = ['FA', 'Manual', 'Burst', 'OTK'] as const;

export const routineFrequencies = ['daily', 'weekly', 'monthly'] as const;
export const routinePriorities = ['high', 'medium', 'low'] as const;
export const routineCategories = ['raid', 'event', 'shop', 'resource', 'progression', 'other'] as const;
export const recurringTaskFrequencies = ['daily', 'weekly', 'monthly'] as const;
export const recurringTaskPriorities = ['high', 'medium', 'low', 'optional'] as const;
export const recurringTaskCategories = [
  'general',
  'raid',
  'shop_trade',
  'skyscope',
  'pro_skip',
  'event',
  'high_rank',
  'low_priority'
] as const;

const nowMs = sql`(unixepoch() * 1000)`;

export const characters = sqliteTable('characters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  version: text('version', { enum: characterVersions }).notNull(),
  notes: text('notes').notNull().default(''),
  isOwned: integer('is_owned', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('characters_name_unique').on(table.name)
}));

export const weapons = sqliteTable('weapons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  type: text('type', { enum: weaponTypes }).notNull(),
  series: text('series', { enum: weaponSeries }).notNull(),
  isHighlanderEligible: integer('is_highlander_eligible', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('weapons_name_unique').on(table.name)
}));

export const weaponCopies = sqliteTable('weapon_copies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  weaponId: integer('weapon_id').notNull().references(() => weapons.id, { onDelete: 'cascade' }),
  stars: integer('stars').notNull().default(0),
  awakeningType: text('awakening_type', { enum: awakeningTypes }).notNull().default('None'),
  awakeningLevel: integer('awakening_level').notNull().default(0),
  quantity: integer('quantity').notNull().default(1),
  notes: text('notes').notNull().default(''),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  weaponStarsUnique: uniqueIndex('weapon_copies_weapon_id_stars_unique').on(table.weaponId, table.stars),
  starsRange: check('weapon_copies_stars_range', sql`${table.stars} BETWEEN 0 AND 5`),
  awakeningLevelRange: check('weapon_copies_awakening_level_range', sql`${table.awakeningLevel} BETWEEN 0 AND 9`),
  quantityMin: check('weapon_copies_quantity_min', sql`${table.quantity} > 0`)
}));

export const summons = sqliteTable('summons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  series: text('series', { enum: summonSeries }).notNull(),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('summons_name_unique').on(table.name)
}));

export const summonCopies = sqliteTable('summon_copies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  summonId: integer('summon_id').notNull().references(() => summons.id, { onDelete: 'cascade' }),
  stars: integer('stars').notNull().default(0),
  quantity: integer('quantity').notNull().default(1),
  notes: text('notes').notNull().default(''),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  summonStarsUnique: uniqueIndex('summon_copies_summon_id_stars_unique').on(table.summonId, table.stars),
  starsRange: check('summon_copies_stars_range', sql`${table.stars} BETWEEN 0 AND 5`),
  quantityMin: check('summon_copies_quantity_min', sql`${table.quantity} > 0`)
}));

export const grids = sqliteTable('grids', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  category: text('category').notNull().default(''),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
});

export const gridWeapons = sqliteTable('grid_weapons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gridId: integer('grid_id').notNull().references(() => grids.id, { onDelete: 'cascade' }),
  slotType: text('slot_type', { enum: gridWeaponSlotTypes }).notNull(),
  slotIndex: integer('slot_index').notNull(),
  weaponId: integer('weapon_id').notNull().references(() => weapons.id, { onDelete: 'restrict' }),
  stars: integer('stars').notNull().default(0)
}, (table) => ({
  slotUnique: uniqueIndex('grid_weapons_grid_id_slot_type_slot_index_unique').on(
    table.gridId,
    table.slotType,
    table.slotIndex
  ),
  slotIndexByType: check('grid_weapons_slot_index_by_type', sql`
    (${table.slotType} = 'mainhand' AND ${table.slotIndex} = 0) OR
    (${table.slotType} = 'basic' AND ${table.slotIndex} BETWEEN 0 AND 8) OR
    (${table.slotType} = 'extra' AND ${table.slotIndex} BETWEEN 0 AND 2)
  `)
}));

export const gridSummons = sqliteTable('grid_summons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gridId: integer('grid_id').notNull().references(() => grids.id, { onDelete: 'cascade' }),
  slotType: text('slot_type', { enum: gridSummonSlotTypes }).notNull(),
  slotIndex: integer('slot_index').notNull(),
  summonId: integer('summon_id').notNull().references(() => summons.id, { onDelete: 'restrict' }),
  stars: integer('stars').notNull().default(0)
}, (table) => ({
  slotUnique: uniqueIndex('grid_summons_grid_id_slot_type_slot_index_unique').on(
    table.gridId,
    table.slotType,
    table.slotIndex
  ),
  slotIndexByType: check('grid_summons_slot_index_by_type', sql`
    (${table.slotType} = 'main' AND ${table.slotIndex} = 0) OR
    (${table.slotType} = 'friend' AND ${table.slotIndex} = 0) OR
    (${table.slotType} = 'sub' AND ${table.slotIndex} BETWEEN 0 AND 3) OR
    (${table.slotType} = 'sub_aura' AND ${table.slotIndex} BETWEEN 0 AND 1)
  `)
}));

export const teams = sqliteTable('teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  type: text('type', { enum: teamTypes }).notNull().default('FA'),
  mcClass: text('mc_class').notNull().default(''),
  mcSkills: text('mc_skills', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  mcNotes: text('mc_notes').notNull().default(''),
  mainhandNote: text('mainhand_note').notNull().default(''),
  gridId: integer('grid_id').references(() => grids.id, { onDelete: 'restrict' }),
  notes: text('notes').notNull().default(''),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('teams_name_unique').on(table.name)
}));

export const teamCharacters = sqliteTable('team_characters', {
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'restrict' }),
  slotIndex: integer('slot_index').notNull(),
  isEssential: integer('is_essential', { mode: 'boolean' }).notNull().default(false)
}, (table) => ({
  slotUnique: uniqueIndex('team_characters_team_id_slot_index_unique').on(table.teamId, table.slotIndex),
  characterUnique: uniqueIndex('team_characters_team_id_character_id_unique').on(table.teamId, table.characterId),
  slotIndexRange: check('team_characters_slot_index_range', sql`${table.slotIndex} BETWEEN 0 AND 4`)
}));

export const routineTasks = sqliteTable('routine_tasks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  frequency: text('frequency', { enum: routineFrequencies }).notNull(),
  priority: text('priority', { enum: routinePriorities }).notNull(),
  category: text('category', { enum: routineCategories }).notNull(),
  rankRequirement: integer('rank_requirement'),
  relatedElement: text('related_element', { enum: elements }),
  relatedGoal: text('related_goal'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  completedAt: integer('completed_at'),
  resetRule: text('reset_rule').notNull().default(''),
  notes: text('notes').notNull().default(''),
  source: text('source').notNull().default('custom'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
});

export const recurringTaskTemplates = sqliteTable('recurring_task_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  frequency: text('frequency', { enum: recurringTaskFrequencies }).notNull(),
  category: text('category', { enum: recurringTaskCategories }).notNull(),
  priority: text('priority', { enum: recurringTaskPriorities }).notNull(),
  minRank: integer('min_rank'),
  sourceUrl: text('source_url'),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  slugUnique: uniqueIndex('recurring_task_templates_slug_unique').on(table.slug)
}));

export const recurringTaskStatuses = sqliteTable('recurring_task_statuses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  templateId: integer('template_id').notNull().references(() => recurringTaskTemplates.id, { onDelete: 'cascade' }),
  periodKey: text('period_key').notNull(),
  isCompleted: integer('is_completed', { mode: 'boolean' }).notNull().default(false),
  completedAt: integer('completed_at'),
  notes: text('notes'),
  skipped: integer('skipped', { mode: 'boolean' }).notNull().default(false),
  skipReason: text('skip_reason'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  templatePeriodUnique: uniqueIndex('recurring_task_statuses_template_id_period_key_unique').on(table.templateId, table.periodKey),
  periodTemplateIndex: index('recurring_task_statuses_period_key_template_id_idx').on(table.periodKey, table.templateId)
}));

export const recurringTaskCustomizations = sqliteTable('recurring_task_customizations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  templateId: integer('template_id').notNull().references(() => recurringTaskTemplates.id, { onDelete: 'cascade' }),
  isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull().default(true),
  customPriority: text('custom_priority', { enum: recurringTaskPriorities }),
  customNotes: text('custom_notes'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  templateUnique: uniqueIndex('recurring_task_customizations_template_id_unique').on(table.templateId)
}));
