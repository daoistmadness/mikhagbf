import * as v from 'valibot';
import { recurringTaskPriorities } from '../../../../schema';

export const recurringTaskPeriodSchema = v.object({
  period_key: v.optional(v.string())
});

export const recurringTaskSkipSchema = v.object({
  period_key: v.optional(v.string()),
  skip_reason: v.optional(v.nullable(v.string()))
});

export const recurringTaskCustomizeSchema = v.object({
  is_enabled: v.optional(v.boolean()),
  custom_priority: v.optional(v.nullable(v.picklist(recurringTaskPriorities))),
  custom_notes: v.optional(v.nullable(v.string()))
});
