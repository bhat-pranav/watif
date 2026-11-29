import { TermSchema } from '@watif/schema';
import { describe, expect, it } from 'vitest';
import { buildCourse } from '../lib/courseDraft';
import { termSummary, courseStatus, gradedShare } from './selectors';
import { evaluateCourse } from '@watif/engine';

describe('recalculation budget (PRD: under 16 ms for 8 courses x 50 items)', () => {
  it('computes the term summary and every course card in under 16 ms (median)', () => {
    let n = 0;
    const newId = () => `id${n++}`;
    const term = TermSchema.parse({
      id: 'term',
      schemaVersion: 1,
      name: 'Winter 2027',
      season: 'Winter',
      year: 2027,
      status: 'active',
      courseOrder: [],
      target: 80,
      benchmarks: [70, 75, 80, 85],
      lockedCourses: {},
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
    });
    const courses = Array.from({ length: 8 }, (_, c) => {
      const course = buildCourse(
        term.id,
        {
          code: `CRS ${100 + c}`,
          units: 0.5,
          components: [
            {
              name: 'Assignments',
              weight: 30,
              kind: 'assignment',
              isBonus: false,
              itemCount: 20,
              keep: 15,
            },
            { name: 'Quizzes', weight: 20, kind: 'quiz', isBonus: false, itemCount: 20, keep: 16 },
            { name: 'Labs', weight: 10, kind: 'lab', isBonus: false, itemCount: 6 },
            { name: 'Midterm', weight: 15, kind: 'midterm', isBonus: false, itemCount: 2 },
            { name: 'Final', weight: 25, kind: 'final', isBonus: false, itemCount: 2 },
          ],
        },
        newId,
      );
      // Grade roughly half the items so both current and projected paths run.
      for (const comp of course.components) {
        comp.items.forEach((it, i) => {
          if (i % 2 === 0) {
            it.status = 'graded';
            it.score = { earned: 60 + ((i * 7) % 40), possible: 100 };
          }
        });
      }
      return course;
    });
    expect(
      courses.reduce((s, c) => s + c.components.reduce((t, k) => t + k.items.length, 0), 0),
    ).toBe(400);

    const run = () => {
      const t0 = performance.now();
      termSummary(courses, term);
      for (const c of courses) {
        courseStatus(c, evaluateCourse(c), term.target, 1);
        gradedShare(c);
      }
      return performance.now() - t0;
    };
    for (let i = 0; i < 5; i++) run(); // warm up the JIT
    const times = Array.from({ length: 21 }, run).sort((a, b) => a - b);
    const median = times[10] ?? Infinity;
    console.info(`recalc median ${median.toFixed(2)} ms`);
    expect(median).toBeLessThan(16);
  });
});
