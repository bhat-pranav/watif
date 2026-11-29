/** Property tests (fast-check, 1,000 runs each) for the M2 pipeline invariants in the PRD. */
import fc from 'fast-check';
import type { Course, Rule } from '@watif/schema';
import { describe, expect, it } from 'vitest';
import {
  EPS,
  evaluateCourse,
  prepareCourse,
  projectWithFreeSet,
  solveCourse,
  solveTerm,
  termAverage,
} from '../src/index';
import { computeCurrent } from '../src/current';
import { comp, course, type ItemSpec } from './fixtures';

const RUNS = { numRuns: 1000 };

const pct = fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }).map((n) => n + 0);
const weight = fc.integer({ min: 0, max: 60 });

const itemSpec: fc.Arbitrary<ItemSpec> = fc.oneof(
  { weight: 3, arbitrary: pct.map((s): ItemSpec => ({ score: s })) },
  { weight: 3, arbitrary: fc.constant<ItemSpec>('p') },
  { weight: 1, arbitrary: fc.constant<ItemSpec>('x') },
  {
    weight: 1,
    arbitrary: fc
      .tuple(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 1, max: 50 }))
      .map(([e, p]): ItemSpec => ({ score: [e, p] })),
  },
);

const assumption = fc.oneof(
  fc.record({ mode: fc.constant('courseAverage' as const), fallback: pct }),
  fc.record({ mode: fc.constant('fixed' as const), value: pct }),
);

function rulesFor(ids: string[], counts: number[]): fc.Arbitrary<Rule[]> {
  const idx = fc.integer({ min: 0, max: ids.length - 1 });
  const id = idx.map((i) => ids[i] as string);
  const bestOf = idx.chain((i) =>
    fc
      .integer({ min: 1, max: counts[i] as number })
      .map((keep): Rule => ({ type: 'bestOf', componentId: ids[i] as string, keep })),
  );
  const replace = fc
    .tuple(id, id)
    .map(([target, source]): Rule => ({ type: 'replaceIfHigher', target, source }));
  const pass = fc
    .tuple(
      fc.uniqueArray(id, { minLength: 1, maxLength: ids.length }),
      pct,
      fc.option(pct, { nil: undefined }),
    )
    .map(([componentIds, minPercent, cap]): Rule => ({
      type: 'passRequirement',
      componentIds,
      minPercent,
      consequence:
        cap === undefined ? { kind: 'minOfCalcAndGroup' } : { kind: 'capAt', value: cap },
    }));
  const transfer = fc
    .tuple(id, fc.uniqueArray(id, { minLength: 1, maxLength: ids.length }))
    .map(([from, to]): Rule => ({ type: 'weightTransfer', from, to }));
  return fc.array(fc.oneof(bestOf, replace, pass, transfer), { maxLength: 4 });
}

const courseArb = (withRules: boolean): fc.Arbitrary<Course> =>
  fc
    .array(
      fc.record({
        weight,
        items: fc.array(itemSpec, { minLength: 1, maxLength: 6 }),
        bonus: fc.oneof(
          { weight: 4, arbitrary: fc.constant(false) },
          { weight: 1, arbitrary: fc.constant(true) },
        ),
        custom: fc.boolean(),
        rels: fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 6, maxLength: 6 }),
      }),
      { minLength: 1, maxLength: 5 },
    )
    .chain((specs) => {
      const ids = specs.map((_, i) => `k${i}`);
      const components = specs.map((s, i) =>
        comp(
          ids[i] as string,
          s.weight,
          s.custom ? s.items.map((it, j) => withRel(it, s.rels[j] as number)) : s.items,
          { bonus: s.bonus, custom: s.custom },
        ),
      );
      const counts = specs.map((s) => s.items.length);
      return fc
        .tuple(withRules ? rulesFor(ids, counts) : fc.constant<Rule[]>([]), assumption)
        .map(([rules, a]) => course({ components, rules, assumption: a }));
    });

function withRel(spec: ItemSpec, rel: number): ItemSpec {
  if (spec === 'p') return { rel };
  if (spec === 'x') return { status: 'excused', rel };
  if (typeof spec === 'number') return { score: spec, rel };
  return { ...spec, rel };
}

const pendingIds = (c: Course) =>
  c.components.flatMap((k) => k.items.filter((it) => it.status === 'pending').map((it) => it.id));

describe('engine properties', () => {
  it('f(x) is monotone non-decreasing in x for any free set', () => {
    fc.assert(
      fc.property(
        courseArb(true).chain((c) =>
          fc.tuple(fc.constant(c), fc.subarray(pendingIds(c)), pct, pct),
        ),
        ([c, free, a, b]) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          const F = new Set(free);
          expect(projectWithFreeSet(c, F, lo)).toBeLessThanOrEqual(
            projectWithFreeSet(c, F, hi) + 1e-9,
          );
        },
      ),
      RUNS,
    );
  });

  it('raising a pending item never lowers the projected grade', () => {
    fc.assert(
      fc.property(
        courseArb(true)
          .filter((c) => pendingIds(c).length > 0)
          .chain((c) => fc.tuple(fc.constant(c), fc.constantFrom(...pendingIds(c)), pct, pct)),
        ([c, itemId, a, b]) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          const at = (v: number) =>
            evaluateCourse({
              ...c,
              components: c.components.map((k) => ({
                ...k,
                items: k.items.map((it) => (it.id === itemId ? { ...it, assumedOverride: v } : it)),
              })),
            }).projected;
          expect(at(lo)).toBeLessThanOrEqual(at(hi) + 1e-9);
        },
      ),
      RUNS,
    );
  });

  it('item order inside a component never changes any output', () => {
    fc.assert(
      fc.property(
        courseArb(true).chain((c) =>
          fc.tuple(
            fc.constant(c),
            fc.tuple(
              ...c.components.map((k) =>
                fc.shuffledSubarray(k.items, { minLength: k.items.length }),
              ),
            ),
          ),
        ),
        ([c, shuffled]) => {
          const reordered: Course = {
            ...c,
            components: c.components.map((k, i) => ({ ...k, items: shuffled[i] ?? k.items })),
          };
          const a = evaluateCourse(c);
          const b = evaluateCourse(reordered);
          expect(b.current).toBe(a.current);
          expect(b.secured).toBe(a.secured);
          expect(b.projected).toBe(a.projected);
        },
      ),
      RUNS,
    );
  });

  it('no-rule courses match the closed-form weighted sum', () => {
    fc.assert(
      fc.property(courseArb(false), (c) => {
        const r = evaluateCourse(c);
        // Closed form, computed independently of the engine: excused items removed, fully
        // excused non-bonus weight spread proportionally over the rest, pending items at the
        // assumed value. courseAverage assumes the graded NON-BONUS weighted average.
        const live = c.components.filter((k) => k.items.some((it) => it.status !== 'excused'));
        const lostWeight = c.components
          .filter((k) => !k.isBonus && !live.includes(k))
          .reduce((s, k) => s + k.weight, 0);
        const liveNonBonus = live.filter((k) => !k.isBonus);
        const liveW = liveNonBonus.reduce((s, k) => s + k.weight, 0);
        const rows = live.flatMap((k) => {
          let w = k.weight;
          if (!k.isBonus && lostWeight > 0) {
            w += liveW > 0 ? (lostWeight * k.weight) / liveW : lostWeight / liveNonBonus.length;
          }
          const items = k.items.filter((it) => it.status !== 'excused');
          const rel = (it: (typeof items)[number]) =>
            k.itemWeighting === 'custom' ? (it.relWeight ?? 1) : 1;
          const relSum = items.reduce((s, it) => s + rel(it), 0);
          return items.map((it) => ({
            bonus: k.isBonus,
            w: (w * rel(it)) / relSum,
            graded:
              it.status === 'graded' && it.score
                ? (it.score.earned / it.score.possible) * 100
                : null,
          }));
        });
        const gradedNonBonus = rows.filter((x) => !x.bonus && x.graded !== null);
        const gw = gradedNonBonus.reduce((s, x) => s + x.w, 0);
        const gradedAvg =
          gw > 0 ? gradedNonBonus.reduce((s, x) => s + x.w * (x.graded as number), 0) / gw : null;
        const assumed =
          c.assumption.mode === 'fixed' ? c.assumption.value : (gradedAvg ?? c.assumption.fallback);
        const total = rows.reduce((s, x) => s + (x.w * (x.graded ?? assumed)) / 100, 0);
        expect(r.projected).toBeCloseTo(total, 6);
      }),
      RUNS,
    );
  });
});

/** Picks a target strictly inside [f(0), f(100)] most of the time, so runs aren't all trivial. */
const targetBetween = (lo: number, hi: number, u: number) => lo + u * (hi - lo);
// Uniform on (0, 1) in 0.001 steps: fc.double clusters at 0, which made most runs `secured`.
const unit = fc.integer({ min: 1, max: 999 }).map((n) => n / 1000);

describe('solver properties (M3)', () => {
  it('an achievable x meets the target and x - 0.1 does not', () => {
    fc.assert(
      fc.property(
        courseArb(true)
          .filter((c) => pendingIds(c).length > 0)
          .chain((c) =>
            fc.tuple(fc.constant(c), fc.subarray(pendingIds(c), { minLength: 1 }), unit),
          ),
        ([c, free, u]) => {
          const F = new Set(free);
          const f = (x: number) => projectWithFreeSet(c, F, x);
          const T = targetBetween(f(0), f(100), u);
          const r = solveCourse(c, { target: T, free: { kind: 'custom', itemIds: free } });
          if (f(0) >= T - EPS) expect(r.status).toBe('secured');
          else if (f(100) < T - EPS) expect(r.status).toBe('impossible');
          else expect(r.status).toBe('achievable');
          if (r.status !== 'achievable') return;
          expect(f(r.required)).toBeGreaterThanOrEqual(T - EPS);
          expect(f(r.required - 0.1)).toBeLessThan(T);
          expect(f(r.exact)).toBeGreaterThanOrEqual(T - EPS);
        },
      ),
      RUNS,
    );
  });

  it('no-rule bisection matches the closed form within 0.001', () => {
    fc.assert(
      fc.property(
        courseArb(false)
          .filter((c) => pendingIds(c).length > 0)
          .chain((c) =>
            fc.tuple(fc.constant(c), fc.subarray(pendingIds(c), { minLength: 1 }), unit),
          ),
        ([c, free, u]) => {
          // Closed form x = 100 * (T - E - A) / W_F, from effective item weights.
          const F = new Set(free);
          const prepared = prepareCourse(c);
          const gradedAvg = computeCurrent(prepared, c.rules).gradedAverage;
          const policy =
            c.assumption.mode === 'fixed'
              ? c.assumption.value
              : (gradedAvg ?? c.assumption.fallback);
          let E = 0;
          let A = 0;
          let WF = 0;
          for (const k of prepared) {
            const relSum = k.items.reduce((s, it) => s + it.rel, 0);
            for (const it of k.items) {
              const w = relSum > 0 ? (k.weight * it.rel) / relSum : 0;
              if (it.status === 'graded') E += (w * (it.percent as number)) / 100;
              else if (F.has(it.id)) WF += w;
              else A += (w * (it.assumedOverride ?? policy)) / 100;
            }
          }
          const T = targetBetween(E + A, E + A + WF, u);
          const r = solveCourse(c, { target: T, free: { kind: 'custom', itemIds: free } });
          if (r.status !== 'achievable' || WF <= EPS) return;
          const closed = (100 * (T - E - A)) / WF;
          expect(Math.abs(r.exact - closed)).toBeLessThanOrEqual(0.001);
        },
      ),
      RUNS,
    );
  });
});

/** 1-4 courses with distinct ids, random units, inclusion and locks. */
const termArb = fc
  .array(
    fc.record({
      c: courseArb(true),
      units: fc.constantFrom(0.25, 0.5, 0.75, 1),
      included: fc.oneof(
        { weight: 4, arbitrary: fc.constant(true) },
        { weight: 1, arbitrary: fc.constant(false) },
      ),
      lock: fc.option(pct, { nil: undefined, freq: 4 }),
    }),
    { minLength: 1, maxLength: 4 },
  )
  .map((rows) => {
    const courses: Course[] = rows.map((r, i) => ({
      ...r.c,
      id: `c${i}`,
      units: r.units,
      includeInAverage: r.included,
    }));
    const lockedCourses: Record<string, number> = {};
    rows.forEach((r, i) => {
      if (r.lock !== undefined) lockedCourses[`c${i}`] = r.lock;
    });
    return { courses, lockedCourses };
  });

/** At least one included, unlocked course with pending work, so the term solve is non-trivial. */
const hasFreeCourse = (t: { courses: Course[]; lockedCourses: Record<string, number> }) =>
  t.courses.some(
    (c) => c.includeInAverage && !(c.id in t.lockedCourses) && pendingIds(c).length > 0,
  );

const termPending = (courses: Course[]) =>
  courses.flatMap((c) => pendingIds(c).map((itemId) => ({ courseId: c.id, itemId })));

describe('term properties (M3)', () => {
  it('raising a pending item never lowers the projected term average', () => {
    fc.assert(
      fc.property(
        termArb
          .filter((t) => termPending(t.courses).length > 0)
          .chain((t) =>
            fc.tuple(fc.constant(t), fc.constantFrom(...termPending(t.courses)), pct, pct),
          ),
        ([t, pick, a, b]) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          const at = (v: number) =>
            termAverage(
              t.courses.map((c) =>
                c.id !== pick.courseId
                  ? c
                  : {
                      ...c,
                      components: c.components.map((k) => ({
                        ...k,
                        items: k.items.map((it) =>
                          it.id === pick.itemId ? { ...it, assumedOverride: v } : it,
                        ),
                      })),
                    },
              ),
              t.lockedCourses,
            );
          const x = at(lo);
          const y = at(hi);
          if (x === null || y === null) {
            expect(x).toBe(y);
            return;
          }
          expect(x).toBeLessThanOrEqual(y + 1e-9);
        },
      ),
      RUNS,
    );
  });

  it('uniform-item term average is monotone in x, and achievable x is the threshold', () => {
    fc.assert(
      fc.property(termArb.filter(hasFreeCourse), pct, pct, unit, (t, a, b, u) => {
        // Term g(x) with every free item at x: locks pin a course, the rest use all pending.
        const g = (x: number) =>
          termAverage(
            t.courses.map((c) => ({
              ...c,
              components: c.components.map((k) => ({
                ...k,
                items: k.items.map((it) =>
                  it.status === 'pending' ? { ...it, assumedOverride: x } : it,
                ),
              })),
            })),
            t.lockedCourses,
          );
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const gl = g(lo);
        const gh = g(hi);
        if (gl === null || gh === null) return;
        expect(gl).toBeLessThanOrEqual(gh + 1e-9);

        const g0 = g(0) as number;
        const g100 = g(100) as number;
        const T = targetBetween(g0, g100, u);
        const r = solveTerm({ ...t, target: T, mode: 'uniformItem' });
        if (r.mode !== 'uniformItem' || r.outcome?.status !== 'achievable') return;
        expect(g(r.outcome.required) as number).toBeGreaterThanOrEqual(T - EPS);
        expect(g(r.outcome.required - 0.1) as number).toBeLessThan(T);
      }),
      RUNS,
    );
  });
});
