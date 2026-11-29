/** Named edge cases from the PRD's engine section, plus the M2 rule-pipeline defaults. */
import { describe, expect, it } from 'vitest';
import { clampForDisplay, evaluateCourse, projectWithFreeSet } from '../src/index';
import { AVG75, comp, course, fixed, withOverride } from './fixtures';

const close = (actual: number | null | undefined, expected: number) => {
  expect(actual).toBeTypeOf('number');
  expect(actual as number).toBeCloseTo(expected, 9);
};

describe('scores and item weights', () => {
  it('converts earned/possible to a percent', () => {
    const c = course({ assumption: AVG75, components: [comp('a', 100, [{ score: [38, 45] }])] });
    close(evaluateCourse(c).current, (38 / 45) * 100);
  });

  it('an assumedOverride beats the policy', () => {
    const c = course({
      assumption: fixed(50),
      components: [comp('a', 50, [80]), comp('fin', 50, [{ override: 90 }])],
    });
    close(evaluateCourse(c).projected, 85);
  });

  it('secured ignores assumedOverride: pending counts as 0', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('a', 50, [80]), comp('fin', 50, [{ override: 90 }])],
    });
    close(evaluateCourse(c).secured, 40);
  });

  it('partial excusal renormalises within the component', () => {
    const c = course({ assumption: AVG75, components: [comp('a', 100, [80, 'x', 60])] });
    const r = evaluateCourse(c);
    close(r.current, 70);
    close(r.projected, 70);
  });

  it('custom relWeights weight items inside a component', () => {
    const c = course({
      assumption: fixed(0),
      components: [
        comp(
          'a',
          30,
          [
            { score: 100, rel: 2 },
            { score: 40, rel: 1 },
          ],
          { custom: true },
        ),
        comp('fin', 70, ['p']),
      ],
    });
    close(evaluateCourse(c).projected, 24);
    close(evaluateCourse(c).current, 80);
  });

  it('zero-weight components contribute nothing', () => {
    const c = course({ assumption: AVG75, components: [comp('z', 0, [10]), comp('a', 100, [80])] });
    const r = evaluateCourse(c);
    close(r.current, 80);
    close(r.secured, 80);
    close(r.projected, 80);
    expect(r.weightGap).toBeNull();
  });
});

describe('weightGap', () => {
  it('reports missing weight', () => {
    const c = course({
      assumption: fixed(100),
      components: [comp('a', 40, ['p']), comp('b', 50, ['p'])],
    });
    const r = evaluateCourse(c);
    close(r.weightGap, 10);
    close(r.projected, 90); // computed anyway, not normalised
  });

  it('reports over-allocation as negative', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('a', 60, ['p']), comp('b', 50, ['p'])],
    });
    close(evaluateCourse(c).weightGap, -10);
  });

  it('ignores bonus weight and tolerates 0.01', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('a', 99.995, ['p']), comp('b', 5, ['p'], { bonus: true })],
    });
    expect(evaluateCourse(c).weightGap).toBeNull();
  });
});

describe('excused components and weightTransfer', () => {
  it('a fully excused component with no transfer spreads its weight proportionally', () => {
    const c = course({
      assumption: fixed(60),
      components: [comp('mid', 30, ['x', 'x']), comp('a', 20, [80]), comp('fin', 50, ['p'])],
    });
    const r = evaluateCourse(c);
    close(r.current, 80);
    close(r.secured, (20 * 80) / 70);
    close(r.projected, (20 * 80 + 50 * 60) / 70);
    close(r.components.find((k) => k.componentId === 'fin')?.effectiveWeight, 50 + (30 * 50) / 70);
  });

  it('weightTransfer moves a fully excused component to its targets', () => {
    const c = course({
      assumption: fixed(60),
      components: [comp('mid', 30, ['x']), comp('a', 20, [80]), comp('fin', 50, ['p'])],
      rules: [{ type: 'weightTransfer', from: 'mid', to: ['fin'] }],
    });
    const r = evaluateCourse(c);
    close(r.secured, 16);
    close(r.projected, 16 + 48);
  });

  it('weightTransfer splits across targets in proportion to their weights', () => {
    const c = course({
      assumption: fixed(100),
      components: [
        comp('mid', 30, ['x']),
        comp('a', 20, [0]),
        comp('b', 10, ['p']),
        comp('c', 40, ['p']),
      ],
      rules: [{ type: 'weightTransfer', from: 'mid', to: ['a', 'b'] }],
    });
    // a gets 20, b gets 10 -> a 40 (scored 0), b 20, c 40.
    close(evaluateCourse(c).projected, 60);
  });

  it('weightTransfer does nothing unless every item in `from` is excused', () => {
    const c = course({
      assumption: fixed(60),
      components: [comp('mid', 30, ['x', 70]), comp('a', 20, [80]), comp('fin', 50, ['p'])],
      rules: [{ type: 'weightTransfer', from: 'mid', to: ['fin'] }],
    });
    close(evaluateCourse(c).projected, 21 + 16 + 30);
  });
});

describe('bestOf', () => {
  it('keeps everything when fewer than k items remain', () => {
    const c = course({
      assumption: fixed(50),
      components: [comp('q', 20, [80, 'x', 'x']), comp('fin', 80, ['p'])],
      rules: [{ type: 'bestOf', componentId: 'q', keep: 2 }],
    });
    close(evaluateCourse(c).projected, 16 + 40);
  });

  it('current view drops only once graded count exceeds k', () => {
    const rules = [{ type: 'bestOf' as const, componentId: 'q', keep: 2 }];
    const two = course({ assumption: AVG75, components: [comp('q', 100, [100, 50, 'p'])], rules });
    close(evaluateCourse(two).current, 75);
    const three = course({ assumption: AVG75, components: [comp('q', 100, [100, 50, 90])], rules });
    close(evaluateCourse(three).current, 95);
  });

  it('pending items compete at their assumed value; secured treats them as 0', () => {
    const c = course({
      assumption: fixed(80),
      components: [comp('q', 100, [60, 'p'])],
      rules: [{ type: 'bestOf', componentId: 'q', keep: 1 }],
    });
    const r = evaluateCourse(c);
    close(r.projected, 80);
    close(r.secured, 60);
  });

  it('ignores relWeights: each kept item weighs W/k (PRD)', () => {
    const c = course({
      assumption: AVG75,
      components: [
        comp(
          'a',
          100,
          [
            { score: 100, rel: 1 },
            { score: 50, rel: 3 },
            { score: 20, rel: 1 },
          ],
          {
            custom: true,
          },
        ),
      ],
      rules: [{ type: 'bestOf', componentId: 'a', keep: 2 }],
    });
    close(evaluateCourse(c).projected, (100 + 50) / 2);
  });
});

describe('replaceIfHigher', () => {
  it('applies in the current view when both sides are graded', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('mid', 30, [50]), comp('fin', 70, [80])],
      rules: [{ type: 'replaceIfHigher', target: 'mid', source: 'fin' }],
    });
    close(evaluateCourse(c).current, 80);
  });

  it('never lowers the target', () => {
    const c = course({
      assumption: fixed(40),
      components: [comp('mid', 30, [90]), comp('fin', 70, ['p'])],
      rules: [{ type: 'replaceIfHigher', target: 'mid', source: 'fin' }],
    });
    close(evaluateCourse(c).projected, 27 + 28);
  });
});

describe('passRequirement', () => {
  const minOfGroup = (finalItem: 'p' | number) =>
    course({
      assumption: fixed(40),
      components: [comp('asn', 40, [100]), comp('mid', 20, [30]), comp('fin', 40, [finalItem])],
      rules: [
        {
          type: 'passRequirement',
          componentIds: ['mid', 'fin'],
          minPercent: 50,
          consequence: { kind: 'minOfCalcAndGroup' },
        },
      ],
    });

  it('minOfCalcAndGroup takes the group average when the group fails', () => {
    close(evaluateCourse(minOfGroup('p')).projected, (20 * 30 + 40 * 40) / 60);
  });

  it('minOfCalcAndGroup leaves the grade alone when the group passes', () => {
    close(evaluateCourse(withOverride(minOfGroup('p'), 'fin-0', 80)).projected, 40 + 6 + 32);
  });

  it('is not applied in the current view until the group is fully graded', () => {
    close(evaluateCourse(minOfGroup('p')).current, (4000 + 600) / 60);
  });

  it('applies in the current view once the group is fully graded', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('asn', 40, [100]), comp('fin', 60, [40])],
      rules: [
        {
          type: 'passRequirement',
          componentIds: ['fin'],
          minPercent: 50,
          consequence: { kind: 'capAt', value: 46 },
        },
      ],
    });
    close(evaluateCourse(c).current, 46);
  });

  it('can make a target unreachable even at 100 elsewhere', () => {
    const c = course({
      assumption: fixed(100),
      components: [comp('asn', 60, ['p']), comp('fin', 40, [20])],
      rules: [
        {
          type: 'passRequirement',
          componentIds: ['fin'],
          minPercent: 50,
          consequence: { kind: 'capAt', value: 46 },
        },
      ],
    });
    close(evaluateCourse(c).projected, 46);
  });
});

describe('bonus and display clamping', () => {
  it('bonus can push the raw grade above 100; display clamps it', () => {
    const c = course({
      assumption: AVG75,
      components: [comp('a', 100, [100]), comp('b', 10, [100], { bonus: true })],
    });
    const r = evaluateCourse(c);
    close(r.projected, 110);
    close(r.current, 110);
    expect(clampForDisplay(r.projected)).toBe(100);
    expect(clampForDisplay(-3)).toBe(0);
    expect(clampForDisplay(72.5)).toBe(72.5);
  });
});

describe('bonus is never counted twice', () => {
  it('courseAverage assumes the graded non-bonus average, not current', () => {
    const c = course({
      assumption: AVG75,
      components: [
        comp('a', 50, [80]),
        comp('fin', 50, ['p']),
        comp('b', 5, [100], { bonus: true }),
      ],
    });
    const r = evaluateCourse(c);
    close(r.current, 85); // 80 + 5 bonus points
    close(r.projected, 40 + 40 + 5); // Final assumed at 80, not 85
  });
});

describe('projectWithFreeSet (M3 f(x))', () => {
  const c = course({
    assumption: AVG75,
    components: [comp('a', 20, [80]), comp('b', 30, ['p']), comp('fin', 50, ['p'])],
  });
  const F = new Set(['fin-0']);

  it('items outside F keep the current average while x varies', () => {
    close(projectWithFreeSet(c, F, 0), 16 + 24);
    close(projectWithFreeSet(c, F, 100), 16 + 24 + 50);
    close(projectWithFreeSet(c, F, 60), 16 + 24 + 30);
  });

  it('agrees with evaluateCourse when x equals the assumed value', () => {
    close(projectWithFreeSet(c, F, 80), evaluateCourse(c).projected);
  });
});
