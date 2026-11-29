import type { Course, ID, Settings } from '@watif/schema';
import { EPS } from './constants';
import { courseObjective } from './evaluate';

export type SolveStatus = 'secured' | 'achievable' | 'impossible' | 'noRemaining';
export type Decimals = Settings['decimals'];

/** Which pending items the solver varies. Solver input, not a persisted shape. */
export type FreeSet =
  { kind: 'allPending' } | { kind: 'finalOnly' } | { kind: 'custom'; itemIds: ID[] };

interface SolveBase {
  target: number;
  /** f(0): the grade with 0 on every free item. Raw. */
  min: number;
  /** f(100): the best possible grade. Raw. */
  max: number;
}

/**
 * - noRemaining: the free set is empty; `grade` is the (fixed) result.
 * - secured: f(0) >= T.
 * - impossible: f(100) < T.
 * - achievable: `required` is the smallest value on the display grid with f(required) >= T
 *   (the PRD's "ceil to display decimals"); `exact` is the continuous root, to 1e-7.
 */
export type SolveOutcome =
  | (SolveBase & { status: 'noRemaining'; grade: number })
  | (SolveBase & { status: 'secured' })
  | (SolveBase & { status: 'impossible' })
  | (SolveBase & { status: 'achievable'; required: number; exact: number });

export type CourseSolveResult = SolveOutcome & { courseId: ID; freeItemIds: ID[] };

export interface CourseSolveOptions {
  target: number;
  free?: FreeSet;
  decimals?: Decimals;
}

export interface LadderRow<R> {
  target: number;
  result: R;
}

const EXACT_TOLERANCE = 1e-7;

/** Sorted ids of the pending items the free set selects. Excused and graded items never count. */
export function resolveFreeSet(course: Course, free: FreeSet = { kind: 'allPending' }): ID[] {
  const custom = free.kind === 'custom' ? new Set(free.itemIds) : null;
  const ids: ID[] = [];
  for (const k of course.components) {
    if (free.kind === 'finalOnly' && k.kind !== 'final') continue;
    for (const it of k.items) {
      if (it.status !== 'pending') continue;
      if (custom && !custom.has(it.id)) continue;
      ids.push(it.id);
    }
  }
  return ids.sort();
}

/** Display ceil to `decimals`, tolerant of float noise just above a grid value. */
export function ceilTo(v: number, decimals: Decimals): number {
  const s = 10 ** decimals;
  return Math.ceil(v * s - EPS * s) / s;
}

/**
 * Generic solver for a monotone non-decreasing f on [0, 100]. `required` comes from a binary
 * search over the integer grid k / 10^d, never from ceiling the continuous root: bisection
 * lands a hair above exact thresholds, and ceiling that would overshoot by one step.
 */
export function solveMonotone(
  f: (x: number) => number,
  target: number,
  opts: { decimals: Decimals; hasFree: boolean },
): SolveOutcome {
  const min = f(0);
  if (!opts.hasFree) return { status: 'noRemaining', target, min, max: min, grade: min };
  const max = f(100);
  const meets = (x: number) => f(x) >= target - EPS;
  if (meets(0)) return { status: 'secured', target, min, max };
  if (!meets(100)) return { status: 'impossible', target, min, max };

  const s = 10 ** opts.decimals;
  let lo = 0;
  let hi = 100 * s;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (meets(mid / s)) hi = mid;
    else lo = mid;
  }
  const required = hi / s;

  let a = 0;
  let b = 100;
  while (b - a > EXACT_TOLERANCE) {
    const mid = (a + b) / 2;
    if (meets(mid)) b = mid;
    else a = mid;
  }
  return { status: 'achievable', target, min, max, required, exact: b };
}

/** Course target solver: f(x) = projected grade with every item in the free set at x. */
export function solveCourse(course: Course, opts: CourseSolveOptions): CourseSolveResult {
  const freeItemIds = resolveFreeSet(course, opts.free);
  const f = courseObjective(course, new Set(freeItemIds));
  const outcome = solveMonotone(f, opts.target, {
    decimals: opts.decimals ?? 1,
    hasFree: freeItemIds.length > 0,
  });
  return { ...outcome, courseId: course.id, freeItemIds };
}

/** Sorted, de-duplicated benchmark targets. */
export function ladderTargets(benchmarks: readonly number[]): number[] {
  return [...new Set(benchmarks)].sort((a, b) => a - b);
}

/** One solver row per benchmark. Callers resolve course.benchmarks ?? settings defaults. */
export function courseLadder(
  course: Course,
  benchmarks: readonly number[],
  opts: Omit<CourseSolveOptions, 'target'> = {},
): LadderRow<CourseSolveResult>[] {
  return ladderTargets(benchmarks).map((target) => ({
    target,
    result: solveCourse(course, { ...opts, target }),
  }));
}
