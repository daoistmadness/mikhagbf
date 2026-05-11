import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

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
  starsRange: sql`CHECK (${table.stars} BETWEEN 0 AND 6)`,
  awakeningLevelRange: sql`CHECK (${table.awakeningLevel} BETWEEN 0 AND 9)`,
  quantityMin: sql`CHECK (${table.quantity} > 0)`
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
  starsRange: sql`CHECK (${table.stars} BETWEEN 0 AND 5)`,
  quantityMin: sql`CHECK (${table.quantity} > 0)`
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
  slotIndexByType: sql`CHECK (
    (${table.slotType} = 'mainhand' AND ${table.slotIndex} = 0) OR
    (${table.slotType} = 'basic' AND ${table.slotIndex} BETWEEN 0 AND 8) OR
    (${table.slotType} = 'extra' AND ${table.slotIndex} BETWEEN 0 AND 2)
  )`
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
  slotIndexByType: sql`CHECK (
    (${table.slotType} = 'main' AND ${table.slotIndex} = 0) OR
    (${table.slotType} = 'friend' AND ${table.slotIndex} = 0) OR
    (${table.slotType} = 'sub' AND ${table.slotIndex} BETWEEN 0 AND 3) OR
    (${table.slotType} = 'sub_aura' AND ${table.slotIndex} BETWEEN 0 AND 1)
  )`
}));

export const teams = sqliteTable('teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  type: text('type', { enum: teamTypes }).notNull().default('FA'),
  mcClass: text('mc_class').notNull().default(''),
  mcSkills: text('mc_skills', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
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
  slotIndexRange: sql`CHECK (${table.slotIndex} BETWEEN 0 AND 4)`
}));
