import type { Course, ID } from '@watif/schema';
import { WEIGHT_TOLERANCE } from './constants';
import { computeCurrent } from './current';
import { runPipeline, type PipelineResult } from './pipeline';
import { prepareCourse, type PreparedItem } from './weights';

/** Per-component numbers for the "How this is calculated" panel (projected view). */
export interface ComponentBreakdown {
  componentId: ID;
  isBonus: boolean;
  /** Weight after weightTransfer and excused redistribution. */
  effectiveWeight: number;
  /** Component percent after bestOf and replaceIfHigher; null if every item is excused. */
  percent: number | null;
  /** effectiveWeight * percent / 100. */
  points: number;
  keptItemIds: ID[];
}

export interface CourseEvaluation {
  /** Graded work only; null when no non-bonus work is graded. Raw (unclamped). */
  current: number | null;
  /** Grade with 0 on every pending item, after all rules. Raw (unclamped). */
  secured: number;
  /** Pending items at their assumed value, after all rules. Raw (unclamped). */
  projected: number;
  /** 100 - sum of non-bonus weights, or null when within tolerance. */
  weightGap: number | null;
  components: ComponentBreakdown[];
}

export function weightGap(course: Pick<Course, 'components'>): number | null {
  const total = course.components.reduce((sum, k) => (k.isBonus ? sum : sum + k.weight), 0);
  const gap = 100 - total;
  return Math.abs(gap) <= WEIGHT_TOLERANCE ? null : gap;
}

/**
 * Assumed value for a pending item: its override, else the course policy. courseAverage uses
 * the graded non-bonus average (not `current`, which already includes bonus points).
 */
function assumedValue(course: Course, gradedAverage: number | null) {
  const policy =
    course.assumption.mode === 'fixed'
      ? course.assumption.value
      : (gradedAverage ?? course.assumption.fallback);
  return (item: PreparedItem): number => item.assumedOverride ?? policy;
}

function breakdown(result: PipelineResult): ComponentBreakdown[] {
  return result.components.map((s) => ({
    componentId: s.componentId,
    isBonus: s.isBonus,
    effectiveWeight: s.effectiveWeight,
    percent: s.percent,
    points: s.percent === null ? 0 : (s.effectiveWeight * s.percent) / 100,
    keptItemIds: s.keptItemIds,
  }));
}

export function evaluateCourse(course: Course): CourseEvaluation {
  const prepared = prepareCourse(course);
  const { current, gradedAverage } = computeCurrent(prepared, course.rules);
  const projected = runPipeline(prepared, course.rules, assumedValue(course, gradedAverage));
  const secured = runPipeline(prepared, course.rules, () => 0);
  return {
    current,
    secured: secured.grade,
    projected: projected.grade,
    weightGap: weightGap(course),
    components: breakdown(projected),
  };
}

/**
 * The solver's f(x): projected grade with every pending item in `free` at x. Pending items
 * outside `free` keep their assumed value (courseAverage uses the current average, which
 * does not move with x). Monotone non-decreasing in x. Raw (unclamped).
 */
export function projectWithFreeSet(course: Course, free: ReadonlySet<ID>, x: number): number {
  return courseObjective(course, free)(x);
}

/**
 * f(x) as a reusable closure: prepares the course and its assumed values once, so solvers can
 * evaluate it many times cheaply. Same semantics as projectWithFreeSet.
 */
export function courseObjective(course: Course, free: ReadonlySet<ID>): (x: number) => number {
  const prepared = prepareCourse(course);
  const assumed = assumedValue(course, computeCurrent(prepared, course.rules).gradedAverage);
  return (x) =>
    runPipeline(prepared, course.rules, (item) => (free.has(item.id) ? x : assumed(item))).grade;
}

/** Display-only clamp to [0, 100]. Solvers always use raw values. */
export function clampForDisplay(n: number): number {
  return Math.min(100, Math.max(0, n));
}
