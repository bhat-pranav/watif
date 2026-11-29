import {
  clampForDisplay,
  evaluateCourse,
  solveCourse,
  solveTerm,
  termAverage,
  type CourseEvaluation,
} from '@watif/engine';
import type { Course, Item, Settings, Term } from '@watif/schema';

export type CourseStatus = 'none' | 'onTrack' | 'atRisk' | 'impossible';

/** Share (0..100) of non-bonus weight that is already graded. */
export function gradedShare(course: Course): number {
  let graded = 0;
  for (const k of course.components) {
    if (k.isBonus) continue;
    const live = k.items.filter((i) => i.status !== 'excused');
    if (live.length === 0) continue;
    graded += (k.weight * live.filter((i) => i.status === 'graded').length) / live.length;
  }
  return graded;
}

export function courseStatus(
  course: Course,
  evaluation: CourseEvaluation,
  termTarget: number | undefined,
  decimals: Settings['decimals'],
): CourseStatus {
  const target = course.target ?? termTarget;
  if (target === undefined) return 'none';
  const r = solveCourse(course, { target, decimals });
  if (r.status === 'impossible') return 'impossible';
  if (r.status === 'achievable' && evaluation.projected < target) return 'atRisk';
  return 'onTrack';
}

/** Value shown for a pending item. Mirrors the engine's assumption policy. */
export function assumedFor(course: Course, evaluation: CourseEvaluation, item: Item): number {
  if (item.assumedOverride !== undefined) return item.assumedOverride;
  if (course.assumption.mode === 'fixed') return course.assumption.value;
  return evaluation.current ?? course.assumption.fallback;
}

/**
 * Per-course grades exactly as the term average counts them (locks applied, capped to 0..100,
 * excluded courses null), so a GPA built from them cannot disagree with the dashboard average.
 */
export function termCourseGrades(
  courses: readonly Course[],
  term: Term,
): { units: number; grade: number | null }[] {
  const solved = solveTerm({
    courses,
    lockedCourses: term.lockedCourses,
    target: 0,
    mode: 'uniformItem',
  });
  return solved.courses.map((e) => ({ units: e.units, grade: e.grade }));
}

export interface TermSummary {
  projected: number | null;
  current: number | null;
  units: number;
}

export function termSummary(courses: readonly Course[], term: Term): TermSummary {
  const included = courses.filter((c) => c.includeInAverage);
  const units = included.reduce((s, c) => s + c.units, 0);
  const projected = termAverage(courses, term.lockedCourses);
  let sum = 0;
  let u = 0;
  for (const c of included) {
    const cur = evaluateCourse(c).current;
    if (cur === null) continue;
    sum += c.units * clampForDisplay(cur);
    u += c.units;
  }
  return { projected, current: u > 0 ? sum / u : null, units };
}
