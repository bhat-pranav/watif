/** Named edge cases for the course solver and the course benchmark ladder (PRD "Calculation engine"). */
import { describe, expect, it } from 'vitest';
import {
  courseLadder,
  evaluateCourse,
  projectWithFreeSet,
  resolveFreeSet,
  solveCourse,
} from '../src/index';
import { AVG75, comp, course, fixed } from './fixtures';

// A1 20% = 80 graded; Midterm 30% pending; Final 50% pending (kind 'final').
const withFinal = course({
  assumption: fixed(70),
  components: [
    comp('a1', 20, [80]),
    comp('mid', 30, ['p'], { kind: 'midterm' }),
    comp('fin', 50, ['p'], { kind: 'final' }),
  ],
});

describe('free sets', () => {
  it('allPending is the default and lists every pending item, sorted', () => {
    expect(resolveFreeSet(withFinal, { kind: 'allPending' })).toEqual(['fin-0', 'mid-0']);
    expect(solveCourse(withFinal, { target: 75 }).freeItemIds).toEqual(['fin-0', 'mid-0']);
  });

  it('finalOnly frees only pending items in final components', () => {
    expect(resolveFreeSet(withFinal, { kind: 'finalOnly' })).toEqual(['fin-0']);
    // Closed form: 16 earned + 30 * 70 / 100 = 21 assumed; x = 100 * (75 - 37) / 50 = 76.
    const r = solveCourse(withFinal, { target: 75, free: { kind: 'finalOnly' } });
    expect(r.status).toBe('achievable');
    if (r.status !== 'achievable') return;
    expect(r.required).toBeCloseTo(76, 9);
    expect(Math.abs(r.exact - 76)).toBeLessThanOrEqual(0.001);
  });

  it('finalOnly with no pending final is noRemaining at the projected grade', () => {
    const c = course({
      assumption: fixed(70),
      components: [
        comp('a1', 50, [80]),
        comp('fin', 50, [90], { kind: 'final' }),
        comp('q', 0, ['p']),
      ],
    });
    const r = solveCourse(c, { target: 75, free: { kind: 'finalOnly' } });
    expect(r.status).toBe('noRemaining');
    expect(r.freeItemIds).toEqual([]);
    if (r.status !== 'noRemaining') return;
    expect(r.grade).toBeCloseTo(evaluateCourse(c).projected, 9);
  });

  it('custom keeps only ids that are pending', () => {
    const ids = resolveFreeSet(withFinal, { kind: 'custom', itemIds: ['mid-0', 'a1-0', 'nope'] });
    expect(ids).toEqual(['mid-0']);
  });

  it('an empty custom set is noRemaining', () => {
    const r = solveCourse(withFinal, { target: 75, free: { kind: 'custom', itemIds: [] } });
    expect(r.status).toBe('noRemaining');
  });

  it('a course with nothing pending is noRemaining at its grade', () => {
    const c = course({ assumption: AVG75, components: [comp('a', 100, [81.2])] });
    const r = solveCourse(c, { target: 90 });
    expect(r.status).toBe('noRemaining');
    if (r.status !== 'noRemaining') return;
    expect(r.grade).toBeCloseTo(81.2, 9);
  });

  it('excused items are never free', () => {
    const c = course({ assumption: AVG75, components: [comp('a', 100, ['x', 'p'])] });
    expect(resolveFreeSet(c, { kind: 'allPending' })).toEqual(['a-1']);
  });
});

describe('statuses and limits', () => {
  it('courseAverage items outside F stay at the current average while x varies', () => {
    // Graded 80 -> items outside F assume 80 regardless of x.
    const c = course({
      assumption: AVG75,
      components: [comp('a', 40, [80]), comp('mid', 20, ['p']), comp('fin', 40, ['p'])],
    });
    // 32 + 16 + 0.4x = 70 -> x = 55.
    const r = solveCourse(c, { target: 70, free: { kind: 'custom', itemIds: ['fin-0'] } });
    expect(r.status).toBe('achievable');
    if (r.status !== 'achievable') return;
    expect(r.required).toBeCloseTo(55, 9);
    expect(projectWithFreeSet(c, new Set(['fin-0']), 0)).toBeCloseTo(48, 9);
  });

  it('a pass requirement can make the target impossible even at 100 elsewhere', () => {
    // Exam already failed at 30; cap at 45 no matter what the project scores.
    const c = course({
      assumption: AVG75,
      components: [comp('exam', 50, [30]), comp('proj', 50, ['p'])],
      rules: [
        {
          type: 'passRequirement',
          componentIds: ['exam'],
          minPercent: 50,
          consequence: { kind: 'capAt', value: 45 },
        },
      ],
    });
    const r = solveCourse(c, { target: 50 });
    expect(r.status).toBe('impossible');
    expect(r.max).toBeCloseTo(45, 9);
  });

  it('bonus can push max above 100, so a target above 100 can be achievable', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('exam', 100, ['p']), comp('bonus', 5, [100], { bonus: true })],
    });
    const r = solveCourse(c, { target: 102 });
    expect(r.max).toBeCloseTo(105, 9);
    expect(r.status).toBe('achievable');
    if (r.status !== 'achievable') return;
    expect(r.required).toBeCloseTo(97, 9);
  });

  it('a zero-weight free set is only ever secured or impossible', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('a', 100, [70]), comp('z', 0, ['p'])],
    });
    expect(solveCourse(c, { target: 70 }).status).toBe('secured');
    expect(solveCourse(c, { target: 70.5 }).status).toBe('impossible');
  });

  it('decimals: 2 rounds the required score up on the 0.01 grid', () => {
    // A 40% = 60; Final 60% pending; target 70 -> x = 76.666... -> 76.67.
    const c = course({
      assumption: AVG75,
      components: [comp('mid', 40, [60]), comp('fin', 60, ['p'])],
    });
    const one = solveCourse(c, { target: 70 });
    const two = solveCourse(c, { target: 70, decimals: 2 });
    expect(one.status === 'achievable' && one.required).toBeCloseTo(76.7, 9);
    expect(two.status === 'achievable' && two.required).toBeCloseTo(76.67, 9);
  });

  it('secured reports the floor with 0 on every free item', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('a', 60, [100]), comp('f', 40, ['p'])],
    });
    const r = solveCourse(c, { target: 60 });
    expect(r.status).toBe('secured');
    expect(r.min).toBeCloseTo(60, 9);
  });
});

describe('course benchmark ladder', () => {
  it('sorts and dedupes benchmarks; statuses run secured -> achievable -> impossible', () => {
    // A 50% = 80 graded; Final 50% pending: f(0) = 40, f(100) = 90.
    const c = course({
      assumption: AVG75,
      components: [comp('a', 50, [80]), comp('f', 50, ['p'])],
    });
    const rows = courseLadder(c, [90, 40, 70, 95, 70]);
    expect(rows.map((r) => r.target)).toEqual([40, 70, 90, 95]);
    expect(rows.map((r) => r.result.status)).toEqual([
      'secured',
      'achievable',
      'achievable',
      'impossible',
    ]);
    const seventy = rows[1]?.result;
    expect(seventy?.status === 'achievable' && seventy.required).toBeCloseTo(60, 9);
  });

  it('passes the free set and decimals through to every row', () => {
    const rows = courseLadder(withFinal, [75], { free: { kind: 'finalOnly' }, decimals: 2 });
    expect(rows[0]?.result.freeItemIds).toEqual(['fin-0']);
  });
});
