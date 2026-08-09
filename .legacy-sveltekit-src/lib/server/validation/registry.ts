import * as v from 'valibot';
import { elements, characterVersions, weaponTypes, weaponSeries, summonSeries } from '../../../../schema';

// Shared primitives
const idSchema = v.pipe(v.number(), v.integer(), v.minValue(1));
const trimmedString = v.pipe(v.string(), v.trim());
const nonEmptyTrimmedString = v.pipe(v.string(), v.trim(), v.minLength(1));
const optionalTrimmedString = v.optional(trimmedString);
const booleanFlag = v.optional(v.boolean());

// Character Schemas
export const characterCreateSchema = v.object({
  name: nonEmptyTrimmedString,
  element: v.picklist(elements),
  version: v.picklist(characterVersions),
  notes: optionalTrimmedString,
  is_owned: booleanFlag,
  level: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  awakening_type: optionalTrimmedString,
  awakening_level: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  emp_notes: optionalTrimmedString,
  ring_earring_notes: optionalTrimmedString,
  role_tags: optionalTrimmedString,
  is_favorite: booleanFlag,
});

export const characterUpdateSchema = v.object({
  id: idSchema,
  name: v.optional(nonEmptyTrimmedString),
  element: v.optional(v.picklist(elements)),
  version: v.optional(v.picklist(characterVersions)),
  notes: optionalTrimmedString,
  is_owned: booleanFlag,
  level: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  awakening_type: optionalTrimmedString,
  awakening_level: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  emp_notes: optionalTrimmedString,
  ring_earring_notes: optionalTrimmedString,
  role_tags: optionalTrimmedString,
  is_favorite: booleanFlag,
});

export const characterDeleteSchema = v.object({
  id: idSchema,
});

// Weapon Schemas
export const weaponCreateSchema = v.object({
  name: nonEmptyTrimmedString,
  element: v.picklist(elements),
  type: v.picklist(weaponTypes),
  series: v.picklist(weaponSeries),
  is_highlander_eligible: v.optional(v.boolean()),
});

export const weaponUpdateSchema = v.object({
  id: idSchema,
  name: v.optional(nonEmptyTrimmedString),
  element: v.optional(v.picklist(elements)),
  type: v.optional(v.picklist(weaponTypes)),
  series: v.optional(v.picklist(weaponSeries)),
  is_highlander_eligible: v.optional(v.boolean()),
});

export const weaponDeleteSchema = v.object({
  id: idSchema,
});

// Summon Schemas
export const summonCreateSchema = v.object({
  name: nonEmptyTrimmedString,
  element: v.picklist(elements),
  series: v.picklist(summonSeries),
});

export const summonUpdateSchema = v.object({
  id: idSchema,
  name: v.optional(nonEmptyTrimmedString),
  element: v.optional(v.picklist(elements)),
  series: v.optional(v.picklist(summonSeries)),
});

export const summonDeleteSchema = v.object({
  id: idSchema,
});

// Type inference
export type CharacterCreateInput = v.InferOutput<typeof characterCreateSchema>;
export type CharacterUpdateInput = v.InferOutput<typeof characterUpdateSchema>;
export type WeaponCreateInput = v.InferOutput<typeof weaponCreateSchema>;
export type WeaponUpdateInput = v.InferOutput<typeof weaponUpdateSchema>;
export type SummonCreateInput = v.InferOutput<typeof summonCreateSchema>;
export type SummonUpdateInput = v.InferOutput<typeof summonUpdateSchema>;
