/**
 * PRD golden cases (docs/PRD.md, "Testing and acceptance criteria").
 * NEVER change an expected value here to make a test pass; stop and ask.
 *
 * M2 asserts current / secured / projected, and checks every PRD required score through the
 * pipeline by pinning the free item with assumedOverride: projected(required) >= T and
 * projected(required - 0.1) < T. M3 asserts solver statuses and required scores.
 */
import { describe, expect, it } from 'vitest';
import { evaluateCourse, solveCourse, solveTerm } from '../src/index';
import { AVG75, comp, course, withOverride } from './fixtures';

const close = (actual: number | null, expected: number) => {
  expect(actual).not.toBeNull();
  expect(actual as number).toBeCloseTo(expected, 9);
};

/** Asserts the PRD required score r is the threshold for target t on the given item. */
function expectThreshold(c: ReturnType<typeof course>, itemId: string, r: number, t: number) {
  const at = evaluateCourse(withOverride(c, itemId, r)).projected;
  const below = evaluateCourse(withOverride(c, itemId, r - 0.1)).projected;
  expect(at).toBeGreaterThanOrEqual(t - 1e-9);
  expect(below).toBeLessThan(t);
}

// G1: A1 20% = 80; Midterm 30% = 70; Final 50% pending. Target 75 -> need 76.0.
const g1 = course({
  assumption: AVG75,
  components: [comp('a1', 20, [80]), comp('mid', 30, [70]), comp('fin', 50, ['p'])],
});

// G2: Quizzes 20%, 5 items, bestOf keep 4: 60..100; Final 80% pending. Target 80 -> 78.8.
const g2 = course({
  assumption: AVG75,
  components: [comp('quiz', 20, [60, 70, 80, 90, 100]), comp('fin', 80, ['p'])],
  rules: [{ type: 'bestOf', componentId: 'quiz', keep: 4 }],
});

// G3: Midterm 30% = 50; Final 70% pending; replaceIfHigher(Midterm <- Final). Target 70 -> 70.0.
const g3 = course({
  assumption: AVG75,
  components: [comp('mid', 30, [50]), comp('fin', 70, ['p'])],
  rules: [{ type: 'replaceIfHigher', target: 'mid', source: 'fin' }],
});

// G4: Assignments 40% = 100; Final 60% pending; Final >= 50 else capAt 46. Target 50 -> 50.0.
const g4 = course({
  assumption: AVG75,
  components: [comp('asn', 40, [100]), comp('fin', 60, ['p'])],
  rules: [
    {
      type: 'passRequirement',
      componentIds: ['fin'],
      minPercent: 50,
      consequence: { kind: 'capAt', value: 46 },
    },
  ],
});

// G5: A 50% = 40; Final 50% pending. Target 75 -> impossible, max 70.0.
const g5 = course({
  assumption: AVG75,
  components: [comp('a', 50, [40]), comp('fin', 50, ['p'])],
});

// G6: A 60% = 100; Final 40% pending. Target 55 -> secured (60.0 with 0 on Final).
const g6 = course({
  assumption: AVG75,
  components: [comp('a', 60, [100]), comp('fin', 40, ['p'])],
});

// G7 (course B only): Midterm 40% = 60, Final 60% pending. B needs 70 -> 76.7 on the Final.
const g7b = course({
  assumption: AVG75,
  components: [comp('mid', 40, [60]), comp('fin', 60, ['p'])],
});

// G8: Exam 100% pending; Bonus component 5% = 100. Target 80 -> 75.0.
const g8 = course({
  assumption: AVG75,
  components: [comp('exam', 100, ['p']), comp('bonus', 5, [100], { bonus: true })],
});

describe('golden course numbers (current / secured / projected)', () => {
  const table = [
    ['G1', g1, 74, 37, 74],
    ['G2', g2, 85, 17, 85],
    ['G3', g3, 50, 15, 50],
    ['G4', g4, 100, 40, 100],
    ['G5', g5, 40, 20, 40],
    ['G6', g6, 100, 60, 100],
    ['G7 course B', g7b, 60, 24, 60],
  ] as const;

  it.each(table)('%s', (_name, c, current, secured, projected) => {
    const r = evaluateCourse(c);
    close(r.current, current);
    close(r.secured, secured);
    close(r.projected, projected);
  });

  it('G8: current is null with only bonus graded; projected uses the fallback', () => {
    const r = evaluateCourse(g8);
    expect(r.current).toBeNull();
    close(r.secured, 5);
    close(r.projected, 80);
  });

  it('G2: quiz component keeps the top 4 -> 85% -> 17 points', () => {
    const quiz = evaluateCourse(g2).components.find((k) => k.componentId === 'quiz');
    close(quiz?.percent ?? null, 85);
    close(quiz?.points ?? null, 17);
    expect(quiz?.keptItemIds).toHaveLength(4);
    expect(quiz?.keptItemIds).not.toContain('quiz-0');
  });
});

describe('golden required scores, checked through the pipeline', () => {
  it('G1: 76.0 on the Final reaches 75', () => expectThreshold(g1, 'fin-0', 76, 75));
  it('G2: 78.8 on the Final reaches 80', () => expectThreshold(g2, 'fin-0', 78.8, 80));
  it('G3: 70.0 on the Final reaches 70 (replaceIfHigher)', () =>
    expectThreshold(g3, 'fin-0', 70, 70));
  it('G3: without the rule, 70 on the Final falls short', () => {
    const noRule = { ...g3, rules: [] };
    expect(evaluateCourse(withOverride(noRule, 'fin-0', 70)).projected).toBeLessThan(70);
    expectThreshold(noRule, 'fin-0', 78.6, 70);
  });
  it('G4: 50.0 on the Final reaches 50; just below, the cap fires at 46', () => {
    expectThreshold(g4, 'fin-0', 50, 50);
    close(evaluateCourse(withOverride(g4, 'fin-0', 49.9)).projected, 46);
  });
  it('G5: max possible is 70.0', () =>
    close(evaluateCourse(withOverride(g5, 'fin-0', 100)).projected, 70));
  it('G6: secured at 60 with 0 on the Final', () =>
    close(evaluateCourse(withOverride(g6, 'fin-0', 0)).projected, 60));
  it("G7: 76.7 on B's Final reaches 70", () => expectThreshold(g7b, 'fin-0', 76.7, 70));
  it('G8: 75.0 on the Exam reaches 80', () => expectThreshold(g8, 'exam-0', 75, 80));
});

function expectRequired(c: ReturnType<typeof course>, target: number, required: number) {
  const r = solveCourse(c, { target });
  expect(r.status).toBe('achievable');
  if (r.status !== 'achievable') return;
  expect(r.required).toBeCloseTo(required, 9);
}

describe('golden solver results (M3)', () => {
  it('G1: achievable, need 76.0', () => expectRequired(g1, 75, 76));
  it('G2: achievable, need 78.8', () => expectRequired(g2, 80, 78.8));
  it('G3: achievable, need 70.0', () => expectRequired(g3, 70, 70));
  it('G3: without the rule, need 78.6', () => expectRequired({ ...g3, rules: [] }, 70, 78.6));
  it('G4: achievable, need 50.0', () => {
    expectRequired(g4, 50, 50);
    const r = solveCourse(g4, { target: 50 });
    expect(r.status === 'achievable' && r.required).not.toBeCloseTo(16.7, 5);
  });
  it('G5: impossible, max possible 70.0', () => {
    const r = solveCourse(g5, { target: 75 });
    expect(r.status).toBe('impossible');
    close(r.max, 70);
  });
  it('G6: secured', () => {
    const r = solveCourse(g6, { target: 55 });
    expect(r.status).toBe('secured');
    close(r.min, 60);
  });
  it('G7: term 75 -> course B needs 70 -> need 76.7 on the Final', () => {
    // Course A has pending work of its own: the lock must override its projection.
    const a = course({ id: 'A', assumption: AVG75, components: [comp('fin', 100, ['p'])] });
    const b = course({
      id: 'B',
      assumption: AVG75,
      components: [comp('mid', 40, [60]), comp('fin', 60, ['p'])],
    });
    const input = { courses: [a, b], lockedCourses: { A: 80 }, target: 75 };

    const byCourse = solveTerm({ ...input, mode: 'uniformCourse' });
    expect(byCourse.mode).toBe('uniformCourse');
    if (byCourse.mode !== 'uniformCourse') return;
    expect(byCourse.status).toBe('achievable');
    close(byCourse.requiredCourseGrade, 70);
    expect(byCourse.results).toHaveLength(1);
    const rb = byCourse.results[0];
    expect(rb?.courseId).toBe('B');
    expect(rb?.status).toBe('achievable');
    expect(rb?.status === 'achievable' && rb.required).toBeCloseTo(76.7, 9);

    // Uniform item score agrees here: B's Final is the only free item in the term.
    const byItem = solveTerm({ ...input, mode: 'uniformItem' });
    expect(byItem.status).toBe('achievable');
    expect(
      byItem.mode === 'uniformItem' &&
        byItem.outcome?.status === 'achievable' &&
        byItem.outcome.required,
    ).toBeCloseTo(76.7, 9);
  });
  it('G8: achievable, need 75.0', () => expectRequired(g8, 80, 75));
});
