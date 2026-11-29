import type { Course, ID, Item } from '@watif/schema';

/** A non-excused item, ready for scoring. */
export interface PreparedItem {
  id: ID;
  status: 'pending' | 'graded';
  /** Graded percent (earned / possible * 100). Bonus work may exceed 100. */
  percent?: number;
  assumedOverride?: number;
  /** Relative weight inside the component (1 under equal weighting). */
  rel: number;
}

export interface PreparedComponent {
  id: ID;
  isBonus: boolean;
  /** Weight after weightTransfer and excused-component redistribution. */
  weight: number;
  /** Non-excused items, sorted by id so summation order never depends on input order. */
  items: PreparedItem[];
  /** bestOf: number of items kept, or undefined to keep all. */
  keep?: number;
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function itemPercent(item: Item): number | undefined {
  return item.score ? (item.score.earned / item.score.possible) * 100 : undefined;
}

/** Splits `amount` over `targets` in proportion to their weights, or equally if all are 0. */
function spread(weights: Map<ID, number>, targets: ID[], amount: number): void {
  if (targets.length === 0) return;
  const total = targets.reduce((s, id) => s + (weights.get(id) ?? 0), 0);
  for (const id of targets) {
    const share = total > 0 ? (weights.get(id) ?? 0) / total : 1 / targets.length;
    weights.set(id, (weights.get(id) ?? 0) + amount * share);
  }
}

/**
 * Pipeline step 1: move weight before anything is scored.
 * - weightTransfer (in rule order) moves a fully excused component's weight to its targets.
 * - Any fully excused non-bonus weight still left is spread over the remaining non-bonus
 *   components, in proportion to their weights. Fully excused bonus weight is dropped.
 * - Excused items are removed; the rest renormalise inside their component.
 * Nothing here depends on scores, so it is constant in the solver's x.
 */
export function prepareCourse(course: Course): PreparedComponent[] {
  const weights = new Map<ID, number>(course.components.map((k) => [k.id, k.weight]));
  const fullyExcused = new Set(
    course.components
      .filter((k) => k.items.every((it) => it.status === 'excused'))
      .map((k) => k.id),
  );

  for (const rule of course.rules) {
    if (rule.type !== 'weightTransfer' || !fullyExcused.has(rule.from)) continue;
    const amount = weights.get(rule.from) ?? 0;
    const targets = [...new Set(rule.to)].filter((id) => id !== rule.from && weights.has(id));
    if (amount === 0 || targets.length === 0) continue;
    weights.set(rule.from, 0);
    spread(weights, targets, amount);
  }

  let lost = 0;
  for (const k of course.components) {
    if (!fullyExcused.has(k.id)) continue;
    if (!k.isBonus) lost += weights.get(k.id) ?? 0;
    weights.set(k.id, 0);
  }
  if (lost !== 0) {
    const live = course.components.filter((k) => !k.isBonus && !fullyExcused.has(k.id));
    spread(
      weights,
      live.map((k) => k.id),
      lost,
    );
  }

  const keep = new Map<ID, number>();
  for (const rule of course.rules) {
    if (rule.type !== 'bestOf') continue;
    const prev = keep.get(rule.componentId);
    keep.set(rule.componentId, prev === undefined ? rule.keep : Math.min(prev, rule.keep));
  }

  return course.components.map((k) => {
    const items: PreparedItem[] = k.items
      .filter((it) => it.status !== 'excused')
      .map((it) => {
        const prepared: PreparedItem = {
          id: it.id,
          status: it.status === 'graded' ? 'graded' : 'pending',
          rel: k.itemWeighting === 'custom' ? (it.relWeight ?? 1) : 1,
        };
        const percent = it.status === 'graded' ? itemPercent(it) : undefined;
        if (percent !== undefined) prepared.percent = percent;
        if (it.assumedOverride !== undefined) prepared.assumedOverride = it.assumedOverride;
        return prepared;
      })
      .sort(byId);
    const component: PreparedComponent = {
      id: k.id,
      isBonus: k.isBonus,
      weight: weights.get(k.id) ?? 0,
      items,
    };
    const kept = keep.get(k.id);
    if (kept !== undefined) component.keep = kept;
    return component;
  });
}
