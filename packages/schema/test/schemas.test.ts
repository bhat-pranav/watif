import { describe, expect, it } from 'vitest';
import {
  CourseSchema,
  CourseStructureShareSchema,
  SettingsSchema,
  TermSchema,
  courseInvariantIssues,
  defaultSettings,
  type Course,
} from '../src/index';

function course(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'c1',
    termId: 't1',
    schemaVersion: 1,
    code: 'SYDE 292',
    units: 0.5,
    includeInAverage: true,
    assumption: { mode: 'courseAverage', fallback: 75 },
    components: [
      {
        id: 'k1',
        name: 'Assignments',
        weight: 20,
        kind: 'assignment',
        isBonus: false,
        itemWeighting: 'equal',
        items: [
          { id: 'i1', name: 'A1', status: 'graded', score: { earned: 8, possible: 10 } },
          { id: 'i2', name: 'A2', status: 'pending' },
        ],
      },
      {
        id: 'k2',
        name: 'Final',
        weight: 80,
        kind: 'final',
        isBonus: false,
        itemWeighting: 'equal',
        items: [{ id: 'i3', name: 'Final', status: 'pending' }],
      },
    ],
    rules: [],
    source: { kind: 'manual' },
    ...overrides,
  };
}

function withComponent(patch: Record<string, unknown>, index = 0): Record<string, unknown> {
  const base = course();
  const components = (base['components'] as Record<string, unknown>[]).map((c, i) =>
    i === index ? { ...c, ...patch } : c,
  );
  return { ...base, components };
}

describe('CourseSchema', () => {
  it('accepts a valid course', () => {
    expect(CourseSchema.safeParse(course()).success).toBe(true);
  });

  it('allows bonus scores above 100% and uncapped assumptions', () => {
    const c = withComponent({
      items: [
        { id: 'i1', name: 'Bonus', status: 'graded', score: { earned: 12, possible: 10 } },
        { id: 'i2', name: 'Other', status: 'pending', assumedOverride: 120 },
      ],
    });
    expect(CourseSchema.safeParse(c).success).toBe(true);
  });

  it.each([
    ['possible = 0', { earned: 1, possible: 0 }],
    ['negative earned', { earned: -1, possible: 10 }],
    ['NaN earned', { earned: Number.NaN, possible: 10 }],
  ])('rejects an invalid score (%s)', (_label, score) => {
    const c = withComponent({
      items: [{ id: 'i1', name: 'A1', status: 'graded', score }],
    });
    expect(CourseSchema.safeParse(c).success).toBe(false);
  });

  it('rejects a graded item with no score', () => {
    const c = withComponent({ items: [{ id: 'i1', name: 'A1', status: 'graded' }] });
    expect(CourseSchema.safeParse(c).success).toBe(false);
  });

  it('rejects weights outside 0..100 and non-finite weights', () => {
    for (const weight of [-1, 100.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(CourseSchema.safeParse(withComponent({ weight })).success).toBe(false);
    }
  });

  it('rejects a component with no items', () => {
    expect(CourseSchema.safeParse(withComponent({ items: [] })).success).toBe(false);
  });

  it('rejects duplicate component and item ids', () => {
    expect(CourseSchema.safeParse(withComponent({ id: 'k2' }, 0)).success).toBe(false);
    const dupItem = withComponent({
      items: [
        { id: 'i1', name: 'A', status: 'pending' },
        { id: 'i1', name: 'B', status: 'pending' },
      ],
    });
    expect(CourseSchema.safeParse(dupItem).success).toBe(false);
  });

  it('rejects ids with unsafe characters', () => {
    expect(CourseSchema.safeParse(course({ id: 'a b' })).success).toBe(false);
    expect(CourseSchema.safeParse(course({ id: '<script>' })).success).toBe(false);
    expect(CourseSchema.safeParse(course({ id: '' })).success).toBe(false);
  });

  it('rejects non-positive or absurd units', () => {
    expect(CourseSchema.safeParse(course({ units: 0 })).success).toBe(false);
    expect(CourseSchema.safeParse(course({ units: 5 })).success).toBe(false);
  });

  describe('rules', () => {
    it('accepts every rule type that references real components', () => {
      const rules = [
        { type: 'bestOf', componentId: 'k1', keep: 1 },
        { type: 'replaceIfHigher', target: 'k1', source: 'k2' },
        {
          type: 'passRequirement',
          componentIds: ['k2'],
          minPercent: 50,
          consequence: { kind: 'capAt', value: 46 },
        },
        {
          type: 'passRequirement',
          componentIds: ['k1', 'k2'],
          minPercent: 50,
          consequence: { kind: 'minOfCalcAndGroup' },
        },
        { type: 'weightTransfer', from: 'k1', to: ['k2'] },
      ];
      expect(CourseSchema.safeParse(course({ rules })).success).toBe(true);
    });

    it('rejects a rule that references a missing component', () => {
      const bad = [{ type: 'replaceIfHigher', target: 'k1', source: 'nope' }];
      expect(CourseSchema.safeParse(course({ rules: bad })).success).toBe(false);
      const bad2 = [{ type: 'weightTransfer', from: 'k1', to: ['k2', 'ghost'] }];
      expect(CourseSchema.safeParse(course({ rules: bad2 })).success).toBe(false);
    });

    it('requires bestOf.keep between 1 and the item count', () => {
      const keep = (n: number) => [{ type: 'bestOf', componentId: 'k1', keep: n }];
      expect(CourseSchema.safeParse(course({ rules: keep(2) })).success).toBe(true);
      expect(CourseSchema.safeParse(course({ rules: keep(0) })).success).toBe(false);
      expect(CourseSchema.safeParse(course({ rules: keep(3) })).success).toBe(false);
      expect(CourseSchema.safeParse(course({ rules: keep(1.5) })).success).toBe(false);
    });

    it('rejects unknown rule types', () => {
      const rules = [{ type: 'curve', componentId: 'k1' }];
      expect(CourseSchema.safeParse(course({ rules })).success).toBe(false);
    });
  });
});

describe('courseInvariantIssues', () => {
  const parsed = (c: Record<string, unknown>): Course => CourseSchema.parse(c);

  it('reports nothing when non-bonus weights sum to 100', () => {
    expect(courseInvariantIssues(parsed(course()))).toEqual([]);
  });

  it('reports the exact gap when weights fall short or run over', () => {
    const short = courseInvariantIssues(parsed(withComponent({ weight: 70 }, 1)));
    expect(short).toHaveLength(1);
    expect(short[0]).toMatchObject({ code: 'weightGap', total: 90, gap: 10 });
    const over = courseInvariantIssues(parsed(withComponent({ weight: 90 }, 1)));
    expect(over[0]).toMatchObject({ code: 'weightGap', total: 110, gap: -10 });
  });

  it('tolerates 0.01 and ignores bonus components', () => {
    expect(courseInvariantIssues(parsed(withComponent({ weight: 79.995 }, 1)))).toEqual([]);
    const withBonus = course();
    (withBonus['components'] as unknown[]).push({
      id: 'k3',
      name: 'Bonus',
      weight: 5,
      kind: 'other',
      isBonus: true,
      itemWeighting: 'equal',
      items: [{ id: 'i4', name: 'Bonus', status: 'pending' }],
    });
    expect(courseInvariantIssues(parsed(withBonus))).toEqual([]);
  });

  it('does not block parsing: a weight gap is a soft issue', () => {
    expect(CourseSchema.safeParse(withComponent({ weight: 10 }, 1)).success).toBe(true);
  });
});

describe('TermSchema', () => {
  const term = {
    id: 't1',
    schemaVersion: 1,
    name: 'Fall 2026',
    season: 'Fall',
    year: 2026,
    status: 'active',
    courseOrder: ['c1', 'c2'],
    benchmarks: [70, 80],
    lockedCourses: { c1: 80 },
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-02T00:00:00.000Z',
  };

  it('accepts a valid term', () => {
    expect(TermSchema.safeParse(term).success).toBe(true);
  });

  it('rejects bad seasons, duplicate course ids, bad locks and bad dates', () => {
    expect(TermSchema.safeParse({ ...term, season: 'Autumn' }).success).toBe(false);
    expect(TermSchema.safeParse({ ...term, courseOrder: ['c1', 'c1'] }).success).toBe(false);
    expect(TermSchema.safeParse({ ...term, lockedCourses: { c1: 101 } }).success).toBe(false);
    expect(TermSchema.safeParse({ ...term, lockedCourses: { 'bad key!': 50 } }).success).toBe(
      false,
    );
    expect(TermSchema.safeParse({ ...term, createdAt: 'yesterday' }).success).toBe(false);
  });
});

describe('SettingsSchema', () => {
  it('accepts the PRD defaults', () => {
    expect(SettingsSchema.safeParse(defaultSettings).success).toBe(true);
    expect(defaultSettings.defaultBenchmarks).toEqual([60, 70, 75, 80, 85, 90]);
    expect(defaultSettings.defaultUnits).toBe(0.5);
  });

  it('rejects duplicate GPA thresholds and bad decimals', () => {
    const dup = {
      ...defaultSettings,
      gpaTable: [
        { min: 50, gpa: 1 },
        { min: 50, gpa: 2 },
      ],
    };
    expect(SettingsSchema.safeParse(dup).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...defaultSettings, decimals: 3 }).success).toBe(false);
  });
});

describe('CourseStructureShareSchema', () => {
  const share = {
    v: 1,
    code: 'MSE 311',
    units: 0.5,
    components: [{ name: 'Reflections', weight: 20, kind: 'other', isBonus: false, itemCount: 7 }],
    rules: [{ type: 'bestOf', componentId: 0, keep: 5 }],
  };

  it('accepts a valid share', () => {
    expect(CourseStructureShareSchema.safeParse(share).success).toBe(true);
  });

  it('is strict: personal fields are rejected, not stripped', () => {
    for (const extra of [{ target: 80 }, { score: 90 }, { id: 'c1' }, { notes: 'hi' }]) {
      expect(CourseStructureShareSchema.safeParse({ ...share, ...extra }).success).toBe(false);
    }
    const scored = {
      ...share,
      components: [{ ...share.components[0], earned: 7, possible: 10 }],
    };
    expect(CourseStructureShareSchema.safeParse(scored).success).toBe(false);
  });

  it('rejects out-of-range rule indexes, bad keep, and itemNames length mismatch', () => {
    const badIndex = { ...share, rules: [{ type: 'bestOf', componentId: 1, keep: 1 }] };
    expect(CourseStructureShareSchema.safeParse(badIndex).success).toBe(false);
    const badKeep = { ...share, rules: [{ type: 'bestOf', componentId: 0, keep: 8 }] };
    expect(CourseStructureShareSchema.safeParse(badKeep).success).toBe(false);
    const names = {
      ...share,
      components: [{ ...share.components[0], itemNames: ['only one'] }],
    };
    expect(CourseStructureShareSchema.safeParse(names).success).toBe(false);
  });

  it('caps itemCount so a crafted link cannot request a huge expansion', () => {
    const huge = { ...share, components: [{ ...share.components[0], itemCount: 1_000_000 }] };
    expect(CourseStructureShareSchema.safeParse(huge).success).toBe(false);
  });
});
