import type { Course, ID } from '@watif/schema';
import { clampForDisplay, courseObjective } from './evaluate';
import {
  ladderTargets,
  resolveFreeSet,
  solveMonotone,
  ceilTo,
  type CourseSolveResult,
  type Decimals,
  type FreeSet,
  type LadderRow,
  type SolveOutcome,
  type SolveStatus,
} from './solve';

export type TermSolveMode = 'uniformItem' | 'uniformCourse';

/**
 * - excluded: includeInAverage is false; ignored entirely (a lock on it too).
 * - locked: pinned at Term.lockedCourses[id].
 * - complete: its free set is empty, so it is fixed at its projected grade.
 * - free: varies with the solver.
 */
export type TermCourseRole = 'excluded' | 'locked' | 'complete' | 'free';

export interface TermCourseEntry {
  courseId: ID;
  units: number;
  role: TermCourseRole;
  /** Grade as counted in the term (capped to [0, 100]): fixed grade, or projected when free. */
  grade: number | null;
}

export interface TermSolveInput {
  courses: readonly Course[];
  lockedCourses: Readonly<Record<ID, number>>;
  target: number;
  mode: TermSolveMode;
  /** Per-course free set; defaults to all pending items. */
  free?: Readonly<Record<ID, FreeSet>>;
  decimals?: Decimals;
}

interface TermSolveBase {
  target: number;
  status: SolveStatus;
  /** Projected term average (pending work at its assumed value); null with no included course. */
  termAverage: number | null;
  courses: TermCourseEntry[];
}

export interface UniformItemTermResult extends TermSolveBase {
  mode: 'uniformItem';
  /** One x on every free item in every free course; null only when no course is included. */
  outcome: SolveOutcome | null;
}

export interface UniformCourseTermResult extends TermSolveBase {
  mode: 'uniformCourse';
  /** y = (T·U − Σ fixed u·g) / U_free, raw; null when no course is free. */
  requiredCourseGrade: number | null;
  /** y rounded up to the display decimals. */
  requiredCourseGradeDisplay: number | null;
  /** The course solver run with target y on each free course, in input order. */
  results: CourseSolveResult[];
  impossibleCourseIds: ID[];
}

export type TermSolveResult = UniformItemTermResult | UniformCourseTermResult;

const hasOwn = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);

interface Classified {
  entries: TermCourseEntry[];
  /** Σ units over included courses. */
  U: number;
  /** Σ u·g over fixed (locked or complete) courses. */
  fixedSum: number;
  free: { course: Course; units: number; freeItemIds: ID[]; f: (x: number) => number }[];
}

/**
 * Splits courses into roles. Course grades enter the term capped to [0, 100] (a course grade
 * cannot exceed 100); the cap is monotone, so bisection over the term stays valid.
 */
function classify(
  courses: readonly Course[],
  lockedCourses: Readonly<Record<ID, number>>,
  freeSets: Readonly<Record<ID, FreeSet>> = {},
): Classified {
  const out: Classified = { entries: [], U: 0, fixedSum: 0, free: [] };
  for (const course of courses) {
    const units = course.units;
    if (!course.includeInAverage) {
      out.entries.push({ courseId: course.id, units, role: 'excluded', grade: null });
      continue;
    }
    out.U += units;
    if (hasOwn(lockedCourses, course.id)) {
      const grade = clampForDisplay(lockedCourses[course.id] as number);
      out.fixedSum += units * grade;
      out.entries.push({ courseId: course.id, units, role: 'locked', grade });
      continue;
    }
    const freeItemIds = resolveFreeSet(
      course,
      hasOwn(freeSets, course.id) ? freeSets[course.id] : undefined,
    );
    const f = courseObjective(course, new Set(freeItemIds));
    if (freeItemIds.length === 0) {
      const grade = clampForDisplay(f(0));
      out.fixedSum += units * grade;
      out.entries.push({ courseId: course.id, units, role: 'complete', grade });
      continue;
    }
    const projected = clampForDisplay(courseObjective(course, new Set())(0));
    out.entries.push({ courseId: course.id, units, role: 'free', grade: projected });
    out.free.push({ course, units, freeItemIds, f });
  }
  return out;
}

function averageOf(c: Classified): number | null {
  if (c.U <= 0) return null;
  const sum = c.entries.reduce((s, e) => (e.grade === null ? s : s + e.units * e.grade), 0);
  return sum / c.U;
}

/** Projected term average: unit-weighted mean of capped course grades, locks applied. */
export function termAverage(
  courses: readonly Course[],
  lockedCourses: Readonly<Record<ID, number>>,
): number | null {
  return averageOf(classify(courses, lockedCourses));
}

export function solveTerm(input: TermSolveInput): TermSolveResult {
  const decimals = input.decimals ?? 1;
  const c = classify(input.courses, input.lockedCourses, input.free);
  const base = { target: input.target, termAverage: averageOf(c), courses: c.entries };

  if (input.mode === 'uniformItem') {
    if (c.U <= 0) return { ...base, mode: 'uniformItem', status: 'noRemaining', outcome: null };
    const U = c.U;
    const g = (x: number) =>
      (c.fixedSum + c.free.reduce((s, k) => s + k.units * clampForDisplay(k.f(x)), 0)) / U;
    const outcome = solveMonotone(g, input.target, { decimals, hasFree: c.free.length > 0 });
    return { ...base, mode: 'uniformItem', status: outcome.status, outcome };
  }

  const Ufree = c.free.reduce((s, k) => s + k.units, 0);
  if (c.U <= 0 || Ufree <= 0) {
    return {
      ...base,
      mode: 'uniformCourse',
      status: 'noRemaining',
      requiredCourseGrade: null,
      requiredCourseGradeDisplay: null,
      results: [],
      impossibleCourseIds: [],
    };
  }
  const y = (input.target * c.U - c.fixedSum) / Ufree;
  // Each course is solved on its capped grade, matching how it counts in the term.
  const results: CourseSolveResult[] = c.free.map((k) => ({
    ...solveMonotone((x) => clampForDisplay(k.f(x)), y, { decimals, hasFree: true }),
    courseId: k.course.id,
    freeItemIds: k.freeItemIds,
  }));
  const impossibleCourseIds = results
    .filter((r) => r.status === 'impossible')
    .map((r) => r.courseId);
  const status: SolveStatus =
    impossibleCourseIds.length > 0
      ? 'impossible'
      : results.every((r) => r.status === 'secured')
        ? 'secured'
        : 'achievable';
  return {
    ...base,
    mode: 'uniformCourse',
    status,
    requiredCourseGrade: y,
    requiredCourseGradeDisplay: ceilTo(y, decimals),
    results,
    impossibleCourseIds,
  };
}

/** One term solve per benchmark, in the chosen mode. */
export function termLadder(
  input: Omit<TermSolveInput, 'target'>,
  benchmarks: readonly number[],
): LadderRow<TermSolveResult>[] {
  return ladderTargets(benchmarks).map((target) => ({
    target,
    result: solveTerm({ ...input, target }),
  }));
}
