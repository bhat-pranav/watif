import { z } from 'zod';
import {
  ComponentKindSchema,
  MAX_COMPONENTS,
  MAX_ITEMS_PER_COMPONENT,
  type AssumptionPolicy,
  type Course,
} from './course';
import { PercentSchema } from './primitives';
import { checkRules, makeRuleSchema, type RuleOf } from './rules';

/** Rules in a share refer to components by index (same field names as Rule). */
export const ShareRuleSchema = makeRuleSchema(z.number().int().min(0));
export type ShareRule = RuleOf<number>;

export const ShareComponentSchema = z
  .strictObject({
    name: z.string().min(1).max(120),
    weight: PercentSchema,
    kind: ComponentKindSchema,
    isBonus: z.boolean(),
    itemCount: z.number().int().min(1).max(MAX_ITEMS_PER_COMPONENT),
    itemNames: z.array(z.string().min(1).max(200)).optional(),
  })
  .refine((c) => c.itemNames === undefined || c.itemNames.length === c.itemCount, {
    message: 'itemNames must have exactly itemCount entries',
    path: ['itemNames'],
  });

/**
 * Structure-only share payload. Strict on purpose: it has no score, status,
 * override, target or id fields, and unknown keys are rejected rather than stripped.
 */
export const CourseStructureShareSchema = z
  .strictObject({
    v: z.literal(1),
    code: z.string().min(1).max(32),
    title: z.string().max(200).optional(),
    term: z.string().max(60).optional(),
    units: z.number().positive().max(4),
    components: z.array(ShareComponentSchema).max(MAX_COMPONENTS),
    rules: z.array(ShareRuleSchema).max(100),
  })
  .superRefine((share, ctx) => {
    checkRules(share.rules, (i) => share.components[i]?.itemCount, ctx);
  });
export type CourseStructureShare = z.infer<typeof CourseStructureShareSchema>;

/** Drop everything personal (ids, scores, statuses, overrides, targets) from a course. */
export function courseToShare(
  _course: Course,
  _options: { term?: string } = {},
): CourseStructureShare {
  throw new Error('not implemented');
}

/** Build a fresh course (all items pending, no scores) from a share payload. */
export function shareToCourse(
  _share: CourseStructureShare,
  _options: {
    newId: () => string;
    termId: string;
    assumption: AssumptionPolicy;
    importedAt: string;
  },
): Course {
  throw new Error('not implemented');
}
