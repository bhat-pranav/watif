import type { Rule } from '@watif/schema';
import { applyPassRequirements, applyReplaceIfHigher, scoreComponent } from './pipeline';
import type { PreparedComponent } from './weights';

/**
 * Current average: graded work only.
 * - Each component counts with the weight of its graded share (bestOf: kept / slots of W;
 *   otherwise graded relWeight / total relWeight of W).
 * - bestOf drops only once graded count exceeds k (top min(k, graded) are kept).
 * - replaceIfHigher applies only when both sides have graded work.
 * - passRequirement applies only once every item in its group is graded or excused.
 * - Bonus adds its graded points on top, unscaled.
 * `current` is null when no non-bonus weight is graded.
 *
 * `gradedAverage` is the plain graded non-bonus weighted average (no bonus points, no pass
 * consequence). The courseAverage assumption uses it, so bonus is never counted twice.
 */
export function computeCurrent(
  prepared: PreparedComponent[],
  rules: Rule[],
): { current: number | null; gradedAverage: number | null } {
  const scored = prepared.map((k) =>
    scoreComponent(k, (item) => (item.status === 'graded' ? item.percent : undefined)),
  );
  applyReplaceIfHigher(scored, rules);

  let num = 0;
  let den = 0;
  let bonusPoints = 0;
  prepared.forEach((k, i) => {
    const s = scored[i];
    if (s?.percent == null) return;
    let share: number;
    if (k.keep !== undefined) {
      share = s.slots > 0 ? s.keptCount / s.slots : 0;
    } else {
      const total = k.items.reduce((sum, it) => sum + it.rel, 0);
      const graded = k.items.reduce((sum, it) => sum + (it.status === 'graded' ? it.rel : 0), 0);
      share = total > 0 ? graded / total : 0;
    }
    const gradedWeight = k.weight * share;
    if (k.isBonus) {
      bonusPoints += (gradedWeight * s.percent) / 100;
    } else {
      num += gradedWeight * s.percent;
      den += gradedWeight;
    }
  });
  if (den <= 0) return { current: null, gradedAverage: null };

  const complete = new Set(
    prepared.filter((k) => k.items.every((it) => it.status === 'graded')).map((k) => k.id),
  );
  const gradedAverage = num / den;
  const current = applyPassRequirements(gradedAverage + bonusPoints, scored, rules, (ids) =>
    ids.every((id) => complete.has(id)),
  );
  return { current, gradedAverage };
}
