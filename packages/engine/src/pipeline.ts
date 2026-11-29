import type { ID, Rule } from '@watif/schema';
import { EPS } from './constants';
import type { PreparedComponent, PreparedItem } from './weights';

export interface ScoredComponent {
  componentId: ID;
  isBonus: boolean;
  /** Effective component weight (after step 1). */
  effectiveWeight: number;
  /** Component percent after bestOf and replaceIfHigher; null when no item has a value. */
  percent: number | null;
  /** Ids of the items counted after bestOf, sorted by id. */
  keptItemIds: ID[];
  /** Number of items counted, and of slots bestOf would count (for graded-share weighting). */
  keptCount: number;
  slots: number;
}

type Valued = { item: PreparedItem; value: number };

/**
 * Pipeline step 3 for one component: keep the top k values (ties broken by higher relWeight,
 * then id, so the choice never depends on input order), then the relWeight-weighted mean.
 * `value` returns undefined for items excluded from this view (pending items in "current").
 */
export function scoreComponent(
  k: PreparedComponent,
  value: (item: PreparedItem) => number | undefined,
): ScoredComponent {
  const valued: Valued[] = [];
  for (const item of k.items) {
    const v = value(item);
    if (v !== undefined) valued.push({ item, value: v });
  }
  const slots = Math.min(k.keep ?? k.items.length, k.items.length);
  const ranked = [...valued].sort(
    (a, b) =>
      b.value - a.value ||
      b.item.rel - a.item.rel ||
      (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0),
  );
  const kept = ranked
    .slice(0, Math.min(slots, ranked.length))
    .sort((a, b) => (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0));

  // PRD: under bestOf each counted item weighs W/k, so relWeights are ignored there. (Honouring
  // them would break monotonicity: a higher score can swap in a heavier, lower-valued set.)
  const relOf = (item: PreparedItem) => (k.keep === undefined ? item.rel : 1);
  let relSum = 0;
  let weighted = 0;
  for (const { item, value: v } of kept) {
    relSum += relOf(item);
    weighted += relOf(item) * v;
  }
  return {
    componentId: k.id,
    isBonus: k.isBonus,
    effectiveWeight: k.weight,
    percent: kept.length > 0 && relSum > 0 ? weighted / relSum : null,
    keptItemIds: kept.map((x) => x.item.id),
    keptCount: kept.length,
    slots,
  };
}

/** Step 4b: target := max(target, source), in rule order, when both sides have a percent. */
export function applyReplaceIfHigher(scored: ScoredComponent[], rules: Rule[]): void {
  const byId = new Map(scored.map((s) => [s.componentId, s]));
  for (const rule of rules) {
    if (rule.type !== 'replaceIfHigher') continue;
    const target = byId.get(rule.target);
    const source = byId.get(rule.source);
    if (target?.percent == null || source?.percent == null) continue;
    target.percent = Math.max(target.percent, source.percent);
  }
}

/** Weighted average of a pass-requirement group; simple mean when the group weighs 0. */
function groupAverage(group: ScoredComponent[]): number | null {
  const withPercent = group.filter((s) => s.percent !== null);
  if (withPercent.length === 0) return null;
  const w = withPercent.reduce((sum, s) => sum + s.effectiveWeight, 0);
  if (w > 0) {
    return withPercent.reduce((sum, s) => sum + s.effectiveWeight * (s.percent as number), 0) / w;
  }
  return withPercent.reduce((sum, s) => sum + (s.percent as number), 0) / withPercent.length;
}

/**
 * Step 6: for each passRequirement whose group average is below the minimum, apply its
 * consequence (capAt -> min(grade, cap); minOfCalcAndGroup -> min(grade, group average)).
 * `applies` lets the current view skip groups that still have pending work.
 */
export function applyPassRequirements(
  grade: number,
  scored: ScoredComponent[],
  rules: Rule[],
  applies: (componentIds: ID[]) => boolean = () => true,
): number {
  const byId = new Map(scored.map((s) => [s.componentId, s]));
  let result = grade;
  for (const rule of rules) {
    if (rule.type !== 'passRequirement' || !applies(rule.componentIds)) continue;
    const group = rule.componentIds
      .map((id) => byId.get(id))
      .filter((s): s is ScoredComponent => s !== undefined);
    const avg = groupAverage(group);
    if (avg === null || avg >= rule.minPercent - EPS) continue;
    result =
      rule.consequence.kind === 'capAt'
        ? Math.min(result, rule.consequence.value)
        : Math.min(result, avg);
  }
  return result;
}

export interface PipelineResult {
  /** Raw course grade: never clamped (bonus may exceed 100). */
  grade: number;
  components: ScoredComponent[];
}

/**
 * Steps 2-6 with every non-excused item valued: graded items at their percent, pending items
 * at `pendingValue`. Projected, secured and the solver's f(x) all come from this one function.
 * Every step is monotone non-decreasing in pending values.
 */
export function runPipeline(
  prepared: PreparedComponent[],
  rules: Rule[],
  pendingValue: (item: PreparedItem) => number,
): PipelineResult {
  const scored = prepared.map((k) =>
    scoreComponent(k, (item) =>
      item.status === 'graded' ? (item.percent as number) : pendingValue(item),
    ),
  );
  applyReplaceIfHigher(scored, rules);
  let grade = 0;
  for (const s of scored) {
    if (s.percent !== null) grade += (s.effectiveWeight * s.percent) / 100;
  }
  return { grade: applyPassRequirements(grade, scored, rules), components: scored };
}
