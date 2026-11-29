import { z } from 'zod';
import {
  DueDateSchema,
  ISODateTimeSchema,
  IdSchema,
  PercentSchema,
  UncappedPercentSchema,
} from './primitives';
import { checkRules, makeRuleSchema } from './rules';

export const MAX_ITEMS_PER_COMPONENT = 200;
export const MAX_COMPONENTS = 100;

export const ComponentKindSchema = z.enum([
  'assignment',
  'quiz',
  'lab',
  'midterm',
  'final',
  'project',
  'participation',
  'other',
]);
export type ComponentKind = z.infer<typeof ComponentKindSchema>;

export const ItemSchema = z
  .object({
    id: IdSchema,
    name: z.string().min(1).max(200),
    relWeight: z.number().positive().optional(),
    status: z.enum(['pending', 'graded', 'excused']),
    // Bonus work may earn more than `possible`; `possible` must be positive.
    score: z.object({ earned: z.number().min(0), possible: z.number().positive() }).optional(),
    assumedOverride: UncappedPercentSchema.optional(),
  })
  .refine((item) => item.status !== 'graded' || item.score !== undefined, {
    message: 'A graded item needs a score',
    path: ['score'],
  });
export type Item = z.infer<typeof ItemSchema>;

export const ComponentSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(120),
  weight: PercentSchema,
  kind: ComponentKindSchema,
  isBonus: z.boolean(),
  dueDate: DueDateSchema.optional(),
  items: z.array(ItemSchema).min(1).max(MAX_ITEMS_PER_COMPONENT),
  itemWeighting: z.enum(['equal', 'custom']),
});
export type Component = z.infer<typeof ComponentSchema>;

export const AssumptionPolicySchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('courseAverage'), fallback: PercentSchema }),
  z.object({ mode: z.literal('fixed'), value: UncappedPercentSchema }),
]);
export type AssumptionPolicy = z.infer<typeof AssumptionPolicySchema>;

export const RuleSchema = makeRuleSchema(IdSchema);
export type Rule = z.infer<typeof RuleSchema>;

export const CourseSourceSchema = z.object({
  kind: z.enum(['manual', 'outline-html', 'paste', 'share']),
  outlineId: z.string().max(64).optional(),
  importedAt: ISODateTimeSchema.optional(),
});

export const CourseSchema = z
  .object({
    id: IdSchema,
    termId: IdSchema,
    schemaVersion: z.literal(1),
    code: z.string().min(1).max(32),
    title: z.string().max(200).optional(),
    section: z.string().max(60).optional(),
    units: z.number().positive().max(4),
    includeInAverage: z.boolean(),
    target: PercentSchema.optional(),
    benchmarks: z.array(PercentSchema).max(20).optional(),
    assumption: AssumptionPolicySchema,
    components: z.array(ComponentSchema).max(MAX_COMPONENTS),
    rules: z.array(RuleSchema).max(100),
    source: CourseSourceSchema,
  })
  .superRefine((course, ctx) => {
    const itemCounts = new Map<string, number>();
    const itemIds = new Set<string>();
    course.components.forEach((component, ci) => {
      if (itemCounts.has(component.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate component id ${component.id}`,
          path: ['components', ci, 'id'],
        });
      }
      itemCounts.set(component.id, component.items.length);
      component.items.forEach((item, ii) => {
        if (itemIds.has(item.id)) {
          ctx.addIssue({
            code: 'custom',
            message: `Duplicate item id ${item.id}`,
            path: ['components', ci, 'items', ii, 'id'],
          });
        }
        itemIds.add(item.id);
      });
    });
    checkRules(course.rules, (id) => itemCounts.get(id), ctx);
  });
export type Course = z.infer<typeof CourseSchema>;

export type CourseInvariantIssue = {
  code: 'weightGap';
  /** Sum of non-bonus component weights. */
  total: number;
  /** 100 - total: positive when weight is missing, negative when over-allocated. */
  gap: number;
  message: string;
};

export const WEIGHT_TOLERANCE = 0.01;

/**
 * Invariants that block saving but not parsing (the PRD's "save anyway"):
 * non-bonus weights must sum to 100 +/- 0.01.
 */
export function courseInvariantIssues(course: Pick<Course, 'components'>): CourseInvariantIssue[] {
  const total = course.components.reduce((sum, c) => (c.isBonus ? sum : sum + c.weight), 0);
  const gap = 100 - total;
  if (Math.abs(gap) <= WEIGHT_TOLERANCE) return [];
  return [
    {
      code: 'weightGap',
      total,
      gap,
      message:
        gap > 0
          ? `Weights add up to ${total}, which is ${gap} short of 100`
          : `Weights add up to ${total}, which is ${-gap} over 100`,
    },
  ];
}
