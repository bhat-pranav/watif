import { z } from 'zod';
import { PercentSchema } from './primitives';

/**
 * Rule shape, generic over how components are referenced:
 * ids (persisted Course) or indexes (CourseStructureShare).
 */
export type RuleOf<R> =
  | { type: 'bestOf'; componentId: R; keep: number }
  | { type: 'replaceIfHigher'; target: R; source: R }
  | {
      type: 'passRequirement';
      componentIds: R[];
      minPercent: number;
      consequence: { kind: 'capAt'; value: number } | { kind: 'minOfCalcAndGroup' };
    }
  | { type: 'weightTransfer'; from: R; to: R[] };

export function makeRuleSchema<R extends z.ZodType>(ref: R): z.ZodType<RuleOf<z.infer<R>>> {
  const schema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('bestOf'), componentId: ref, keep: z.number().int().min(1) }),
    z.object({ type: z.literal('replaceIfHigher'), target: ref, source: ref }),
    z.object({
      type: z.literal('passRequirement'),
      componentIds: z.array(ref).min(1).max(100),
      minPercent: PercentSchema,
      consequence: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('capAt'), value: PercentSchema }),
        z.object({ kind: z.literal('minOfCalcAndGroup') }),
      ]),
    }),
    z.object({ type: z.literal('weightTransfer'), from: ref, to: z.array(ref).min(1).max(100) }),
  ]);
  // The generic `ref` defeats Zod's own inference; RuleOf<R> is the authoritative shape.
  return schema as unknown as z.ZodType<RuleOf<z.infer<R>>>;
}

export function mapRuleRefs<A, B>(rule: RuleOf<A>, f: (ref: A) => B): RuleOf<B> {
  switch (rule.type) {
    case 'bestOf':
      return { type: 'bestOf', componentId: f(rule.componentId), keep: rule.keep };
    case 'replaceIfHigher':
      return { type: 'replaceIfHigher', target: f(rule.target), source: f(rule.source) };
    case 'passRequirement':
      return {
        type: 'passRequirement',
        componentIds: rule.componentIds.map(f),
        minPercent: rule.minPercent,
        consequence: rule.consequence,
      };
    case 'weightTransfer':
      return { type: 'weightTransfer', from: f(rule.from), to: rule.to.map(f) };
  }
}

function ruleRefs<R>(rule: RuleOf<R>): R[] {
  switch (rule.type) {
    case 'bestOf':
      return [rule.componentId];
    case 'replaceIfHigher':
      return [rule.target, rule.source];
    case 'passRequirement':
      return rule.componentIds;
    case 'weightTransfer':
      return [rule.from, ...rule.to];
  }
}

/**
 * Cross-field rule checks shared by Course (id refs) and share payloads (index refs):
 * every reference must resolve, and bestOf.keep must be within 1..itemCount.
 * `itemCountOf` returns undefined for an unknown reference.
 */
export function checkRules<R>(
  rules: RuleOf<R>[],
  itemCountOf: (ref: R) => number | undefined,
  ctx: z.RefinementCtx,
  path: (string | number)[] = ['rules'],
): void {
  rules.forEach((rule, i) => {
    for (const ref of ruleRefs(rule)) {
      if (itemCountOf(ref) === undefined) {
        ctx.addIssue({
          code: 'custom',
          message: `Rule references unknown component ${String(ref)}`,
          path: [...path, i],
        });
      }
    }
    if (rule.type === 'bestOf') {
      const count = itemCountOf(rule.componentId);
      if (count !== undefined && rule.keep > count) {
        ctx.addIssue({
          code: 'custom',
          message: `bestOf.keep (${rule.keep}) exceeds the component's item count (${count})`,
          path: [...path, i, 'keep'],
        });
      }
    }
  });
}
