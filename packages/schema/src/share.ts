import { z } from 'zod';
import {
  ComponentKindSchema,
  CourseSchema,
  MAX_COMPONENTS,
  MAX_ITEMS_PER_COMPONENT,
  type AssumptionPolicy,
  type Course,
} from './course';
import { PercentSchema } from './primitives';
import { checkRules, makeRuleSchema, mapRuleRefs, type RuleOf } from './rules';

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
  course: Course,
  options: { term?: string } = {},
): CourseStructureShare {
  const indexById = new Map(course.components.map((c, i) => [c.id, i]));
  const toIndex = (id: string): number => {
    const index = indexById.get(id);
    if (index === undefined) throw new Error(`Unknown component id ${id}`);
    return index;
  };
  const share = {
    v: 1 as const,
    code: course.code,
    ...(course.title !== undefined && { title: course.title }),
    ...(options.term !== undefined && { term: options.term }),
    units: course.units,
    components: course.components.map((component) => {
      const names = component.items.map((item) => item.name);
      const isDefault = names.every(
        (name, i) => name === defaultItemName(component.name, i, names.length),
      );
      return {
        name: component.name,
        weight: component.weight,
        kind: component.kind,
        isBonus: component.isBonus,
        itemCount: component.items.length,
        ...(isDefault ? {} : { itemNames: names }),
      };
    }),
    rules: course.rules.map((rule) => mapRuleRefs(rule, toIndex)),
  };
  return CourseStructureShareSchema.parse(share);
}

function defaultItemName(componentName: string, index: number, itemCount: number): string {
  return itemCount === 1 ? componentName : `${componentName} ${index + 1}`;
}

/** Build a fresh course (all items pending, no scores) from a share payload. */
export function shareToCourse(
  share: CourseStructureShare,
  options: {
    /** Id generator, injected so this package needs no nanoid dependency. */
    newId: () => string;
    termId: string;
    assumption: AssumptionPolicy;
    importedAt: string;
  },
): Course {
  const componentIds = share.components.map(() => options.newId());
  const course = {
    id: options.newId(),
    termId: options.termId,
    schemaVersion: 1 as const,
    code: share.code,
    ...(share.title !== undefined && { title: share.title }),
    units: share.units,
    includeInAverage: true,
    assumption: options.assumption,
    components: share.components.map((component, ci) => ({
      id: componentIds[ci] as string,
      name: component.name,
      weight: component.weight,
      kind: component.kind,
      isBonus: component.isBonus,
      items: Array.from({ length: component.itemCount }, (_, i) => ({
        id: options.newId(),
        name: component.itemNames?.[i] ?? defaultItemName(component.name, i, component.itemCount),
        status: 'pending' as const,
      })),
      itemWeighting: 'equal' as const,
    })),
    rules: share.rules.map((rule) => mapRuleRefs(rule, (i) => componentIds[i] as string)),
    source: { kind: 'share' as const, importedAt: options.importedAt },
  };
  return CourseSchema.parse(course);
}
