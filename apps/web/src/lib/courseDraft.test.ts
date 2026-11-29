import { CourseSchema, courseInvariantIssues } from '@watif/schema';
import { describe, expect, it } from 'vitest';
import { buildCourse, draftWeightTotal, type CourseDraft } from './courseDraft';

let n = 0;
const ids = () => `id${++n}`;

const g1: CourseDraft = {
  code: 'SYDE 292',
  title: 'Test',
  units: 0.5,
  components: [
    { name: 'A1', weight: 20, kind: 'assignment', isBonus: false, itemCount: 1 },
    { name: 'Midterm', weight: 30, kind: 'midterm', isBonus: false, itemCount: 1 },
    { name: 'Final', weight: 50, kind: 'final', isBonus: false, itemCount: 1 },
  ],
};

describe('buildCourse', () => {
  it('produces a schema-valid course with all items pending', () => {
    const c = buildCourse('term1', g1, ids);
    expect(CourseSchema.safeParse(c).success).toBe(true);
    expect(c.source.kind).toBe('manual');
    expect(c.components.every((k) => k.items.every((i) => i.status === 'pending'))).toBe(true);
    expect(courseInvariantIssues(c)).toEqual([]);
  });

  it('names multiple items "<name> 1..n" and a single item after the component', () => {
    const c = buildCourse(
      'term1',
      {
        ...g1,
        components: [{ name: 'Quiz', weight: 100, kind: 'quiz', isBonus: false, itemCount: 3 }],
      },
      ids,
    );
    expect(c.components[0]?.items.map((i) => i.name)).toEqual(['Quiz 1', 'Quiz 2', 'Quiz 3']);
    const single = buildCourse('term1', g1, ids);
    expect(single.components[0]?.items.map((i) => i.name)).toEqual(['A1']);
  });

  it('creates a bestOf rule referencing the component id', () => {
    const c = buildCourse(
      'term1',
      {
        ...g1,
        components: [
          { name: 'Quiz', weight: 20, kind: 'quiz', isBonus: false, itemCount: 5, keep: 4 },
          { name: 'Final', weight: 80, kind: 'final', isBonus: false, itemCount: 1 },
        ],
      },
      ids,
    );
    expect(c.rules).toEqual([{ type: 'bestOf', componentId: c.components[0]?.id, keep: 4 }]);
    expect(CourseSchema.safeParse(c).success).toBe(true);
  });

  it('ignores keep when it is not below the item count', () => {
    const c = buildCourse(
      'term1',
      {
        ...g1,
        components: [
          { name: 'Quiz', weight: 100, kind: 'quiz', isBonus: false, itemCount: 3, keep: 3 },
        ],
      },
      ids,
    );
    expect(c.rules).toEqual([]);
  });

  it('reports a weight gap through courseInvariantIssues', () => {
    const c = buildCourse('term1', { ...g1, components: g1.components.slice(0, 2) }, ids);
    expect(courseInvariantIssues(c)[0]?.gap).toBe(50);
  });
});

describe('draftWeightTotal', () => {
  it('sums non-bonus weights only', () => {
    expect(
      draftWeightTotal([
        { name: 'A', weight: 95, kind: 'other', isBonus: false, itemCount: 1 },
        { name: 'B', weight: 5, kind: 'other', isBonus: true, itemCount: 1 },
      ]),
    ).toBe(95);
  });
});
