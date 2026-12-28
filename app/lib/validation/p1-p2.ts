import { z } from 'zod';

export const copySchema = z.object({
  stars: z.number().int().min(0).max(5),
  quantity: z.number().int().min(0).optional(),
  awakening_type: z.string().trim().max(64).optional(),
  awakening_level: z.number().int().min(0).max(10).optional(),
  transcendence_level: z.number().int().min(0).max(5).optional(),
  notes: z.string().max(2000).optional(),
  plus_marks: z.number().int().min(0).optional(),
  ax_skills: z.string().max(2000).optional(),
  skill_level: z.number().int().min(0).max(20).optional(),
  sub_aura_relevance: z.boolean().optional(),
  is_favorite: z.boolean().optional()
});

export const syncImportSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(1000)
});

export const registryListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  full: z.enum(['true', 'false']).optional(),
  element: z.string().trim().max(32).optional(),
  version: z.string().trim().max(32).optional(),
  series: z.string().trim().max(64).optional(),
  type: z.string().trim().max(64).optional(),
  name: z.string().trim().max(200).optional(),
  owned: z.enum(['true', 'false']).optional()
});

export const exportQuerySchema = z.object({
  scope: z.enum(['full', 'owned-characters', 'characters', 'team', 'element']).default('full'),
  element: z.enum(['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark']).optional(),
  include_unowned: z.enum(['true', 'false']).optional(),
  include_character_details: z.enum(['true', 'false']).optional(),
  prompt_optimized: z.enum(['true', 'false']).optional(),
  include_unowned_characters: z.enum(['true', 'false']).optional(),
  characters: z.enum(['owned', 'all']).optional(),
  recurring_tasks: z.enum(['summary', 'pending', 'full', 'none']).optional(),
  include: z.string().optional(),
  format: z.enum(['nested', 'compact']).default('nested')
});

export function queryObject(url: URL) {
  return Object.fromEntries(url.searchParams.entries());
}
