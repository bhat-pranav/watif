/** Named edge cases for the term-average solver and the term ladder (PRD "Term-average solver"). */
import { describe, expect, it } from 'vitest';
import { solveCourse, solveTerm, termAverage, termLadder } from '../src/index';
import { AVG75, comp, course } from './fixtures';

// f(0) = 40, f(100) = 90 for the free Final.
const a = course({
  id: 'A',
  assumption: AVG75,
  components: [comp('a', 50, [80]), comp('f', 50, ['p'], { kind: 'final' })],
});
// f(0) = 30, f(100) = 80.
const b = course({
  id: 'B',
  assumption: AVG75,
  components: [comp('b', 50, [60]), comp('f', 50, ['p'], { kind: 'final' })],
});
const done = course({ id: 'D', assumption: AVG75, components: [comp('x', 100, [90])] });

describe('uniform item score', () => {
  it('solves one x across every free item, weighted by units', () => {
    // (40 + 0.5x + 30 + 0.5x) / 2 = 75 -> x = 80.
    const r = solveTerm({ courses: [a, b], lockedCourses: {}, target: 75, mode: 'uniformItem' });
    expect(
      r.mode === 'uniformItem' && r.outcome?.status === 'achievable' && r.outcome.required,
    ).toBeCloseTo(80, 9);
  });

  it('weights courses by units', () => {
    const a1 = { ...a, units: 1 };
    // (1 * (40 + 0.5x) + 0.5 * (30 + 0.5x)) / 1.5 = 70 -> 55 + 0.75x = 105 -> x = 66.666.. -> 66.7.
    const r = solveTerm({ courses: [a1, b], lockedCourses: {}, target: 70, mode: 'uniformItem' });
    expect(
      r.mode === 'uniformItem' && r.outcome?.status === 'achievable' && r.outcome.required,
    ).toBeCloseTo(66.7, 9);
  });

  it('courses with no remaining work are fixed at their grade', () => {
    // (90 + 30 + 0.5x) / 2 = 80 -> x = 80.
    const r = solveTerm({ courses: [done, b], lockedCourses: {}, target: 80, mode: 'uniformItem' });
    expect(r.courses.find((c) => c.courseId === 'D')?.role).toBe('complete');
    expect(
      r.mode === 'uniformItem' && r.outcome?.status === 'achievable' && r.outcome.required,
    ).toBeCloseTo(80, 9);
  });

  it('all courses fixed -> noRemaining with the term average', () => {
    const r = solveTerm({
      courses: [done, a],
      lockedCourses: { A: 70 },
      target: 85,
      mode: 'uniformItem',
    });
    expect(r.status).toBe('noRemaining');
    expect(r.termAverage).toBeCloseTo(80, 9);
  });

  it('secured and impossible use the whole term', () => {
    const lo = solveTerm({ courses: [a, b], lockedCourses: {}, target: 35, mode: 'uniformItem' });
    const hi = solveTerm({ courses: [a, b], lockedCourses: {}, target: 86, mode: 'uniformItem' });
    expect(lo.status).toBe('secured');
    expect(hi.status).toBe('impossible');
    expect(hi.mode === 'uniformItem' && hi.outcome?.max).toBeCloseTo(85, 9);
  });

  it('respects a per-course free set', () => {
    const c = course({
      id: 'C',
      assumption: { mode: 'fixed', value: 50 },
      components: [comp('m', 50, ['p']), comp('f', 50, ['p'], { kind: 'final' })],
    });
    // Only C's Final is free; its Midterm stays at 50 -> 25 + 0.5x = 70 -> x = 90.
    const r = solveTerm({
      courses: [c],
      lockedCourses: {},
      target: 70,
      mode: 'uniformItem',
      free: { C: { kind: 'finalOnly' } },
    });
    expect(
      r.mode === 'uniformItem' && r.outcome?.status === 'achievable' && r.outcome.required,
    ).toBeCloseTo(90, 9);
  });
});

describe('uniform course grade', () => {
  it('y > 100 flags the course as impossible', () => {
    // y = (90 * 1 - 0.5 * 50) / 0.5 = 130.
    const r = solveTerm({
      courses: [a, b],
      lockedCourses: { A: 50 },
      target: 90,
      mode: 'uniformCourse',
    });
    expect(r.status).toBe('impossible');
    if (r.mode !== 'uniformCourse') return;
    expect(r.requiredCourseGrade).toBeCloseTo(130, 9);
    expect(r.impossibleCourseIds).toEqual(['B']);
  });

  it('y < 0 is secured', () => {
    const a1 = { ...a, units: 1 };
    // y = (60 * 1.5 - 1 * 100) / 0.5 = -20.
    const r = solveTerm({
      courses: [a1, b],
      lockedCourses: { A: 100 },
      target: 60,
      mode: 'uniformCourse',
    });
    expect(r.status).toBe('secured');
    expect(r.mode === 'uniformCourse' && r.requiredCourseGrade).toBeCloseTo(-20, 9);
  });

  it('runs the course solver per free course and rounds y up for display', () => {
    // Fixed D = 90 -> y = (75 * 1.5 - 0.5 * 90) / 1 = 67.5.
    const r = solveTerm({
      courses: [done, a, b],
      lockedCourses: {},
      target: 75,
      mode: 'uniformCourse',
    });
    expect(r.status).toBe('achievable');
    if (r.mode !== 'uniformCourse') return;
    expect(r.requiredCourseGrade).toBeCloseTo(67.5, 9);
    expect(r.requiredCourseGradeDisplay).toBeCloseTo(67.5, 9);
    expect(r.results.map((x) => x.courseId)).toEqual(['A', 'B']);
    // A: 40 + 0.5x = 67.5 -> 55; B: 30 + 0.5x = 67.5 -> 75.
    const [ra, rb] = r.results;
    expect(ra?.status === 'achievable' && ra.required).toBeCloseTo(55, 9);
    expect(rb?.status === 'achievable' && rb.required).toBeCloseTo(75, 9);
  });

  it('solves each course on its capped grade: bonus above 100 cannot meet y > 100', () => {
    // Raw max for X is 105 (exam + 5% bonus), but a course counts at most 100 in the term.
    const x = course({
      id: 'X',
      assumption: AVG75,
      components: [comp('exam', 100, ['p']), comp('bonus', 5, [100], { bonus: true })],
    });
    const l = course({ id: 'L', assumption: AVG75, components: [comp('a', 100, ['p'])] });
    const input = { courses: [l, x], lockedCourses: { L: 98 }, target: 100 };
    // y = (100 * 1 - 0.5 * 98) / 0.5 = 102.
    const r = solveTerm({ ...input, mode: 'uniformCourse' });
    expect(r.status).toBe('impossible');
    if (r.mode !== 'uniformCourse') return;
    expect(r.requiredCourseGrade).toBeCloseTo(102, 9);
    expect(r.impossibleCourseIds).toEqual(['X']);
    expect(r.results[0]?.max).toBeCloseTo(100, 9);
    // The standalone course solver stays raw: 97 + 5 bonus = 102.
    const raw = solveCourse(x, { target: 102 });
    expect(raw.status === 'achievable' && raw.required).toBeCloseTo(97, 9);
    // Uniform item agrees with the capped view: (49 + 0.5 * 100) < 100.
    expect(solveTerm({ ...input, mode: 'uniformItem' }).status).toBe('impossible');
  });

  it('every course fixed -> noRemaining', () => {
    const r = solveTerm({ courses: [done], lockedCourses: {}, target: 80, mode: 'uniformCourse' });
    expect(r.status).toBe('noRemaining');
    expect(r.mode === 'uniformCourse' && r.requiredCourseGrade).toBeNull();
  });
});

describe('inclusion and locks', () => {
  it('no included courses -> noRemaining with a null average', () => {
    const ex = { ...a, includeInAverage: false };
    for (const mode of ['uniformItem', 'uniformCourse'] as const) {
      const r = solveTerm({ courses: [ex], lockedCourses: {}, target: 80, mode });
      expect(r.status).toBe('noRemaining');
      expect(r.termAverage).toBeNull();
    }
  });

  it('locks on excluded or unknown courses are ignored', () => {
    const ex = { ...a, includeInAverage: false };
    const r = solveTerm({
      courses: [ex, b],
      lockedCourses: { A: 100, ghost: 100 },
      target: 55,
      mode: 'uniformItem',
    });
    expect(r.courses.find((c) => c.courseId === 'A')?.role).toBe('excluded');
    // B alone: 30 + 0.5x = 55 -> x = 50.
    expect(
      r.mode === 'uniformItem' && r.outcome?.status === 'achievable' && r.outcome.required,
    ).toBeCloseTo(50, 9);
  });

  it('an excluded impossible course is never flagged', () => {
    const hopeless = course({
      id: 'H',
      includeInAverage: false,
      assumption: AVG75,
      components: [comp('a', 90, [0]), comp('f', 10, ['p'])],
    });
    const r = solveTerm({
      courses: [hopeless, b],
      lockedCourses: {},
      target: 60,
      mode: 'uniformCourse',
    });
    expect(r.status).toBe('achievable');
    expect(r.mode === 'uniformCourse' && r.impossibleCourseIds).toEqual([]);
  });

  it('a lock overrides a course that still has pending work', () => {
    const r = solveTerm({
      courses: [a, b],
      lockedCourses: { A: 80 },
      target: 75,
      mode: 'uniformItem',
    });
    expect(r.courses.find((c) => c.courseId === 'A')).toMatchObject({ role: 'locked', grade: 80 });
  });
});

describe('termAverage', () => {
  it('is the unit-weighted projected average with locks applied', () => {
    // A projected: 40 + 0.5 * 80 = 80 (courseAverage = 80); B: 30 + 0.5 * 60 = 60.
    expect(termAverage([a, b], {})).toBeCloseTo(70, 9);
    expect(termAverage([a, b], { B: 90 })).toBeCloseTo(85, 9);
  });

  it('caps each course grade at 100 before averaging', () => {
    const bonus = course({
      id: 'X',
      assumption: AVG75,
      components: [comp('e', 100, [100]), comp('bonus', 10, [100], { bonus: true })],
    });
    expect(termAverage([bonus, done], {})).toBeCloseTo(95, 9);
  });

  it('is null with no included courses', () => {
    expect(termAverage([{ ...a, includeInAverage: false }], {})).toBeNull();
  });
});

describe('term benchmark ladder', () => {
  it('one sorted row per benchmark, in the chosen mode', () => {
    const rows = termLadder(
      { courses: [a, b], lockedCourses: {}, mode: 'uniformItem' },
      [86, 35, 75],
    );
    expect(rows.map((r) => r.target)).toEqual([35, 75, 86]);
    expect(rows.map((r) => r.result.status)).toEqual(['secured', 'achievable', 'impossible']);
  });
});
