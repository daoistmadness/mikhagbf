import { sql } from 'drizzle-orm';
import { check, integer, index, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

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
  'Draconic',
  'Ancestral',
  'Ennead',
  'Astral',
  'Seraphic',
  'Revenant',
  'NWF',
  'World',
  'Superlative',
  'Illustrious',
  'Other'
] as const;

export const awakeningTypes = ['None', 'Attack', 'Defense', 'Special'] as const;
export const teamCharacterSlotRoles = ['Standard', 'Sacrifice', 'Swap Target'] as const;

export const summonSeries = [
  'Omega',
  'Primal',
  'Providence',
  'Genesis',
  'Archangel',
  'Six Dragons',
  'Dynamis',
  'Arcarum',
  'Primarch',
  'Beast',
  'Seasonal',
  'Event',
  'Collab',
  'Other'
] as const;

export const gridWeaponSlotTypes = ['mainhand', 'basic', 'extra'] as const;
export const gridSummonSlotTypes = ['main', 'friend', 'sub', 'sub_aura'] as const;
export const teamTypes = ['FA', 'Manual', 'Burst', 'OTK'] as const;
export const userRoles = ['user', 'admin'] as const;
export type UserRole = (typeof userRoles)[number];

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

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  tokenLookup: text('token_lookup').unique(),
  pinHash: text('pin_hash').notNull(),
  pinSet: integer('pin_set', { mode: 'boolean' }).notNull().default(false),
  publicSlug: text('public_slug').unique(),
  publicExport: integer('public_export', { mode: 'boolean' }).notNull().default(false),
  role: text('role', { enum: userRoles }).notNull().default('user'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  roleValid: check('users_role_valid', sql`${table.role} IN ('user', 'admin')`)
}));

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at').notNull()
}, (table) => ({
  userIndex: index('sessions_user_id_idx').on(table.userId),
  expiresIndex: index('sessions_expires_at_idx').on(table.expiresAt)
}));

export const characters = sqliteTable('characters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  version: text('version', { enum: characterVersions }).notNull(),
  wikiDetails: text('wiki_details', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  imageFile: text('image_file'),
  imageUrl: text('image_url'),
  imageSyncedAt: integer('image_synced_at'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('characters_name_unique').on(table.name)
}));

export const characterOwnership = sqliteTable('character_ownership', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  isOwned: integer('is_owned', { mode: 'boolean' }).notNull().default(false),
  notes: text('notes').notNull().default(''),
  level: integer('level').notNull().default(0),
  awakeningType: text('awakening_type').notNull().default(''),
  awakeningLevel: integer('awakening_level').notNull().default(0),
  empNotes: text('emp_notes').notNull().default(''),
  ringEarringNotes: text('ring_earring_notes').notNull().default(''),
  roleTags: text('role_tags').notNull().default(''),
  isFavorite: integer('is_favorite', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  userCharacterUnique: uniqueIndex('character_ownership_user_id_character_id_unique').on(table.userId, table.characterId)
}));

export const weapons = sqliteTable('weapons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  type: text('type', { enum: weaponTypes }).notNull(),
  series: text('series', { enum: weaponSeries }).notNull(),
  isHighlanderEligible: integer('is_highlander_eligible', { mode: 'boolean' }).notNull().default(true),
  imageFile: text('image_file'),
  imageUrl: text('image_url'),
  imageSyncedAt: integer('image_synced_at'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('weapons_name_unique').on(table.name)
}));

export const weaponCopies = sqliteTable('weapon_copies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  weaponId: integer('weapon_id').notNull().references(() => weapons.id, { onDelete: 'cascade' }),
  stars: integer('stars').notNull().default(0),
  awakeningType: text('awakening_type', { enum: awakeningTypes }).notNull().default('None'),
  awakeningLevel: integer('awakening_level').notNull().default(0),
  transcendenceLevel: integer('transcendence_level').notNull().default(0),
  quantity: integer('quantity').notNull().default(1),
  notes: text('notes').notNull().default(''),
  plusMarks: integer('plus_marks').notNull().default(0),
  axSkills: text('ax_skills').notNull().default(''),
  skillLevel: integer('skill_level').notNull().default(1),
  isFavorite: integer('is_favorite', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  weaponStarsUnique: uniqueIndex('weapon_copies_user_id_weapon_id_stars_unique').on(table.userId, table.weaponId, table.stars),
  starsRange: check('weapon_copies_stars_range', sql`${table.stars} BETWEEN 0 AND 5`),
  awakeningLevelRange: check('weapon_copies_awakening_level_range', sql`${table.awakeningLevel} BETWEEN 0 AND 9`),
  transcendenceLevelRange: check('weapon_copies_transcendence_level_range', sql`${table.transcendenceLevel} BETWEEN 0 AND 5`),
  quantityMin: check('weapon_copies_quantity_min', sql`${table.quantity} > 0`),
  plusMarksMin: check('weapon_copies_plus_marks_min', sql`${table.plusMarks} >= 0`),
  skillLevelMin: check('weapon_copies_skill_level_min', sql`${table.skillLevel} >= 1`)
}));

export const summons = sqliteTable('summons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  series: text('series', { enum: summonSeries }).notNull(),
  imageFile: text('image_file'),
  imageUrl: text('image_url'),
  imageSyncedAt: integer('image_synced_at'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('summons_name_unique').on(table.name)
}));

export const summonCopies = sqliteTable('summon_copies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  summonId: integer('summon_id').notNull().references(() => summons.id, { onDelete: 'cascade' }),
  stars: integer('stars').notNull().default(0),
  quantity: integer('quantity').notNull().default(1),
  transcendenceLevel: integer('transcendence_level').notNull().default(0),
  notes: text('notes').notNull().default(''),
  plusMarks: integer('plus_marks').notNull().default(0),
  subAuraRelevance: integer('sub_aura_relevance', { mode: 'boolean' }).notNull().default(false),
  isFavorite: integer('is_favorite', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  summonStarsUnique: uniqueIndex('summon_copies_user_id_summon_id_stars_unique').on(table.userId, table.summonId, table.stars),
  starsRange: check('summon_copies_stars_range', sql`${table.stars} BETWEEN 0 AND 5`),
  quantityMin: check('summon_copies_quantity_min', sql`${table.quantity} > 0`),
  transcendenceLevelRange: check('summon_copies_transcendence_level_range', sql`${table.transcendenceLevel} BETWEEN 0 AND 5`),
  plusMarksMin: check('summon_copies_plus_marks_min', sql`${table.plusMarks} >= 0`)
}));

export const grids = sqliteTable('grids', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  category: text('category').notNull().default(''),
  highlanderEnabled: integer('highlander_enabled', { mode: 'boolean' }).notNull().default(false),
  highlanderReason: text('highlander_reason'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  userElementNameIndex: index('grids_user_id_element_name_idx').on(table.userId, table.element, table.name),
  userElementIdIndex: index('grids_user_id_element_id_idx').on(table.userId, table.element, table.id)
}));

export const gridWeapons = sqliteTable('grid_weapons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gridId: integer('grid_id').notNull().references(() => grids.id, { onDelete: 'cascade' }),
  slotType: text('slot_type', { enum: gridWeaponSlotTypes }).notNull(),
  slotIndex: integer('slot_index').notNull(),
  weaponId: integer('weapon_id').notNull().references(() => weapons.id, { onDelete: 'restrict' }),
  weaponCopyId: integer('weapon_copy_id').references(() => weaponCopies.id, { onDelete: 'set null' }),
  stars: integer('stars').notNull().default(0),
  transcendenceLevel: integer('transcendence_level').notNull().default(0),
  augmentation: text('augmentation'),
  keySkill2: text('key_skill_2'),
  keySkill3: text('key_skill_3')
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
  `),
  transcendenceLevelRange: check('grid_weapons_transcendence_level_range', sql`${table.transcendenceLevel} BETWEEN 0 AND 5`)
}));

export const gridSummons = sqliteTable('grid_summons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gridId: integer('grid_id').notNull().references(() => grids.id, { onDelete: 'cascade' }),
  slotType: text('slot_type', { enum: gridSummonSlotTypes }).notNull(),
  slotIndex: integer('slot_index').notNull(),
  summonId: integer('summon_id').notNull().references(() => summons.id, { onDelete: 'restrict' }),
  summonCopyId: integer('summon_copy_id').references(() => summonCopies.id, { onDelete: 'set null' }),
  stars: integer('stars').notNull().default(0),
  transcendenceLevel: integer('transcendence_level').notNull().default(0)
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
  `),
  transcendenceLevelRange: check('grid_summons_transcendence_level_range', sql`${table.transcendenceLevel} BETWEEN 0 AND 5`)
}));

export const teams = sqliteTable('teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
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
  nameUnique: uniqueIndex('teams_user_id_name_unique').on(table.userId, table.name)
}));

export const teamCharacters = sqliteTable('team_characters', {
  teamId: integer('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'restrict' }),
  slotIndex: integer('slot_index').notNull(),
  isEssential: integer('is_essential', { mode: 'boolean' }).notNull().default(false),
  slotRole: text('slot_role', { enum: teamCharacterSlotRoles }).notNull().default('Standard')
}, (table) => ({
  slotUnique: uniqueIndex('team_characters_team_id_slot_index_unique').on(table.teamId, table.slotIndex),
  characterUnique: uniqueIndex('team_characters_team_id_character_id_unique').on(table.teamId, table.characterId),
  slotIndexRange: check('team_characters_slot_index_range', sql`${table.slotIndex} BETWEEN 0 AND 4`)
}));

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
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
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
  templatePeriodUnique: uniqueIndex('recurring_task_statuses_user_id_template_id_period_key_unique').on(table.userId, table.templateId, table.periodKey),
  periodTemplateIndex: index('recurring_task_statuses_user_id_period_key_template_id_idx').on(table.userId, table.periodKey, table.templateId)
}));

export const recurringTaskCustomizations = sqliteTable('recurring_task_customizations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  templateId: integer('template_id').notNull().references(() => recurringTaskTemplates.id, { onDelete: 'cascade' }),
  isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull().default(true),
  customPriority: text('custom_priority', { enum: recurringTaskPriorities }),
  customNotes: text('custom_notes'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  templateUnique: uniqueIndex('recurring_task_customizations_user_id_template_id_unique').on(table.userId, table.templateId)
}));

export const accountProfile = sqliteTable('account_profile', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  rank: integer('rank'),
  defaultMcClass: text('default_mc_class'),
  masterLevel: integer('master_level'),
  hardModeUnlocked: integer('hard_mode_unlocked').notNull().default(0),
  notes: text('notes'),
  updatedAt: integer('updated_at')
});

export const VALID_TIERS = ['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Nightmare'] as const;

export const uniteAndFight = sqliteTable('unite_and_fight', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  tier: text('tier'),
  updatedAt: integer('updated_at')
});

export const eternals = sqliteTable('eternals', {
  id: integer('id').primaryKey({ autoIncrement: true }).notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  obtained: integer('obtained').notNull().default(0),
  uncapStage: integer('uncap_stage').notNull().default(0),
  revenantWeapon: integer('revenant_weapon').notNull().default(0),
  revenantWeaponFlb: integer('revenant_weapon_flb').notNull().default(0),
  transcendenceStage: integer('transcendence_stage').notNull().default(0),
  updatedAt: integer('updated_at')
}, (table) => ({
  userNameUnique: uniqueIndex('eternals_user_id_name_unique').on(table.userId, table.name)
}));

export const evokers = sqliteTable('evokers', {
  id: integer('id').primaryKey({ autoIncrement: true }).notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  obtained: integer('obtained').notNull().default(0),
  uncapStage: integer('uncap_stage').notNull().default(0),
  sephiraDomain: integer('sephira_domain').notNull().default(0),
  nwfWeaponStage: integer('nwf_weapon_stage').notNull().default(0),
  updatedAt: integer('updated_at')
}, (table) => ({
  userNameUnique: uniqueIndex('evokers_user_id_name_unique').on(table.userId, table.name)
}));

// Six Replicard Sandbox zones — seeded by migration 0020, one row per element.
export const sandboxZones = sqliteTable('sandbox_zones', {
  id: integer('id').primaryKey({ autoIncrement: true }).notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }),
  unlocked: integer('unlocked').notNull().default(0),
  bossCleared: integer('boss_cleared').notNull().default(0),
  hostMaterialsFarmed: integer('host_materials_farmed').notNull().default(0),
  updatedAt: integer('updated_at')
}, (table) => ({
  userNameUnique: uniqueIndex('sandbox_zones_user_id_name_unique').on(table.userId, table.name)
}));

// Main-story islands with Proud difficulty free quests — seeded by migration 0020.
// List is ordered by in-game story progression. Adjust seed rows if needed.
export const proudQuests = sqliteTable('proud_quests', {
  id: integer('id').primaryKey({ autoIncrement: true }).notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  cleared: integer('cleared').notNull().default(0),
  updatedAt: integer('updated_at')
}, (table) => ({
  userNameUnique: uniqueIndex('proud_quests_user_id_name_unique').on(table.userId, table.name)
}));

export const rateLimitCounters = sqliteTable('rate_limit_counters', {
  key: text('key').primaryKey(),
  attempts: integer('attempts').notNull().default(0),
  windowStart: integer('window_start').notNull()
});

export const setupGuides = sqliteTable('setup_guides', {
  id: integer('id').primaryKey({ autoIncrement: true }).notNull(),
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  element: text('element', { enum: elements }).notNull(),
  contentType: text('content_type').notNull(),
  difficulty: text('difficulty').notNull(),
  teamType: text('team_type').notNull(),
  tags: text('tags').notNull().default('[]'),
  published: integer('published', { mode: 'boolean' }).notNull().default(false),
  publishedAt: text('published_at'),
  sections: text('sections').notNull().default('[]'),
  setupPayload: text('setup_payload'),
  relatedGbfSlugs: text('related_gbf_slugs').notNull().default('[]'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull()
}, (table) => ({
  slugUnique: uniqueIndex('setup_guides_slug_unique').on(table.slug)
}));

export const registrySyncHeads = sqliteTable('registry_sync_heads', {
  registryType: text('registry_type').primaryKey(),
  revision: integer('revision').notNull().default(0),
  contentChecksum: text('content_checksum'),
  publicationId: text('publication_id'),
  targetOrigin: text('target_origin'),
  updatedAt: integer('updated_at').notNull()
}, (table) => ({
  registryTypeValid: check('registry_sync_heads_type_valid', sql`${table.registryType} IN ('characters', 'weapons', 'summons')`)
}));

export const registrySyncReceipts = sqliteTable('registry_sync_receipts', {
  registryType: text('registry_type').notNull(),
  publicationId: text('publication_id').notNull(),
  revision: integer('revision').notNull(),
  contentChecksum: text('content_checksum').notNull(),
  recordCount: integer('record_count').notNull(),
  schemaVersion: integer('schema_version').notNull(),
  targetOrigin: text('target_origin').notNull(),
  createdAt: integer('created_at').notNull()
}, (table) => ({
  pk: primaryKey({ columns: [table.registryType, table.publicationId] }),
  registryRevisionIdx: index('registry_sync_receipts_registry_revision_idx').on(table.registryType, table.revision),
  registryTypeValid: check('registry_sync_receipts_type_valid', sql`${table.registryType} IN ('characters', 'weapons', 'summons')`)
}));
