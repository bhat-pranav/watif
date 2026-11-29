import fc from 'fast-check';
import {
  BackupDataSchema,
  CourseSchema,
  CourseStructureShareSchema,
  SettingsSchema,
  type BackupData,
  type Course,
  type CourseStructureShare,
  type Settings,
} from '../src/index';

// Generators emit raw objects and pass them through the real schemas, so a generator that
// drifts from the schema fails loudly instead of silently testing the wrong thing.
// Optional keys are omitted (never `undefined`) and -0 is normalised away: JSON cannot
// round-trip either, and neither can occur in persisted data.

const nz = (n: number): number => n + 0; // -0 -> 0

const percent = fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }).map(nz);
const uncapped = fc.double({ min: 0, max: 1000, noNaN: true, noDefaultInfinity: true }).map(nz);
const positive = fc.double({ min: 0.001, max: 1000, noNaN: true, noDefaultInfinity: true }).map(nz);
const units = fc.double({ min: 0.25, max: 4, noNaN: true, noDefaultInfinity: true }).map(nz);

const text = (max: number) => fc.string({ unit: 'grapheme', minLength: 1, maxLength: max });
const idArb = fc.stringMatching(/^[A-Za-z0-9_-]{1,16}$/);
const uniqueIds = (n: number) => fc.uniqueArray(idArb, { minLength: n, maxLength: n });

const isoDateTime = fc
  .date({
    min: new Date('2000-01-01T00:00:00.000Z'),
    max: new Date('2100-01-01T00:00:00.000Z'),
    noInvalidDate: true,
  })
  .map((d) => d.toISOString());
const isoDate = isoDateTime.map((s) => s.slice(0, 10));

const kind = fc.constantFrom(
  'assignment',
  'quiz',
  'lab',
  'midterm',
  'final',
  'project',
  'participation',
  'other',
);

const assumption = fc.oneof(
  fc.record({ mode: fc.constant('courseAverage'), fallback: percent }),
  fc.record({ mode: fc.constant('fixed'), value: uncapped }),
);

type Ref<R> = (index: number) => R;

/** Rules over `itemCounts.length` components, referencing them through `ref`. */
function rulesArb<R>(itemCounts: number[], ref: Ref<R>) {
  const n = itemCounts.length;
  if (n === 0) return fc.constant([] as Record<string, unknown>[]);
  const idx = fc.integer({ min: 0, max: n - 1 });
  const bestOf = idx.chain((i) =>
    fc
      .integer({ min: 1, max: itemCounts[i] as number })
      .map((keep) => ({ type: 'bestOf', componentId: ref(i), keep })),
  );
  const replace = fc
    .tuple(idx, idx)
    .map(([t, s]) => ({ type: 'replaceIfHigher', target: ref(t), source: ref(s) }));
  const pass = fc.record({
    type: fc.constant('passRequirement'),
    componentIds: fc
      .uniqueArray(idx, { minLength: 1, maxLength: n })
      .map((a) => a.map((i) => ref(i))),
    minPercent: percent,
    consequence: fc.oneof(
      fc.record({ kind: fc.constant('capAt'), value: percent }),
      fc.record({ kind: fc.constant('minOfCalcAndGroup') }),
    ),
  });
  const transfer = fc.record({
    type: fc.constant('weightTransfer'),
    from: idx.map((i) => ref(i)),
    to: fc.uniqueArray(idx, { minLength: 1, maxLength: n }).map((a) => a.map((i) => ref(i))),
  });
  return fc.array(fc.oneof(bestOf, replace, pass, transfer), { maxLength: 4 });
}

// ---------------------------------------------------------------- course

const itemRaw = (id: string) =>
  fc
    .record(
      {
        id: fc.constant(id),
        name: text(20),
        relWeight: positive,
        status: fc.constantFrom('pending', 'graded', 'excused'),
        score: fc.record({ earned: uncapped, possible: positive }),
        assumedOverride: uncapped,
      },
      { requiredKeys: ['id', 'name', 'status'] },
    )
    .map((item) => {
      // A graded item must carry a score; other statuses may or may not.
      if (item.status === 'graded' && item.score === undefined) {
        return { ...item, score: { earned: 1, possible: 2 } };
      }
      return item;
    });

const componentRaw = (ids: string[]) => {
  const [componentId, ...itemIds] = ids;
  return fc.record(
    {
      id: fc.constant(componentId as string),
      name: text(20),
      weight: percent,
      kind,
      isBonus: fc.boolean(),
      dueDate: fc.oneof(isoDate, isoDateTime),
      items: fc.tuple(...itemIds.map((id) => itemRaw(id))),
      itemWeighting: fc.constantFrom('equal', 'custom'),
    },
    { requiredKeys: ['id', 'name', 'weight', 'kind', 'isBonus', 'items', 'itemWeighting'] },
  );
};

/** Valid courses with arbitrary (not necessarily 100%) weights, graded items and rules. */
export const courseArb: fc.Arbitrary<Course> = fc
  .array(fc.integer({ min: 1, max: 5 }), { maxLength: 5 })
  .chain((itemCounts) => {
    const idCount = 2 + itemCounts.length + itemCounts.reduce((a, b) => a + b, 0);
    return uniqueIds(idCount).chain((ids) => {
      const [courseId, termId, ...rest] = ids as [string, string, ...string[]];
      const componentIds: string[] = [];
      const comps: fc.Arbitrary<unknown>[] = [];
      let offset = 0;
      for (const count of itemCounts) {
        const slice = rest.slice(offset, offset + 1 + count);
        offset += 1 + count;
        componentIds.push(slice[0] as string);
        comps.push(componentRaw(slice));
      }
      return fc.record(
        {
          id: fc.constant(courseId),
          termId: fc.constant(termId),
          schemaVersion: fc.constant(1),
          code: text(12),
          title: text(40),
          section: text(8),
          units,
          includeInAverage: fc.boolean(),
          target: percent,
          benchmarks: fc.array(percent, { maxLength: 6 }),
          assumption,
          components: fc.tuple(...comps),
          rules: rulesArb(itemCounts, (i) => componentIds[i] as string),
          source: fc.record(
            {
              kind: fc.constantFrom('manual', 'outline-html', 'paste', 'share'),
              outlineId: text(10),
              importedAt: isoDateTime,
            },
            { requiredKeys: ['kind'] },
          ),
        },
        {
          requiredKeys: [
            'id',
            'termId',
            'schemaVersion',
            'code',
            'units',
            'includeInAverage',
            'assumption',
            'components',
            'rules',
            'source',
          ],
        },
      );
    });
  })
  .map((raw) => CourseSchema.parse(raw));

// ----------------------------------------------------------------- share

const shareComponentRaw = fc.integer({ min: 1, max: 6 }).chain((itemCount) =>
  fc.record(
    {
      name: text(20),
      weight: percent,
      kind,
      isBonus: fc.boolean(),
      itemCount: fc.constant(itemCount),
      itemNames: fc.array(text(12), { minLength: itemCount, maxLength: itemCount }),
    },
    { requiredKeys: ['name', 'weight', 'kind', 'isBonus', 'itemCount'] },
  ),
);

/** Valid, canonical share payloads, generated independently of courseToShare. */
export const shareArb: fc.Arbitrary<CourseStructureShare> = fc
  .array(shareComponentRaw, { maxLength: 6 })
  .chain((components) =>
    fc.record(
      {
        v: fc.constant(1),
        code: text(12),
        title: text(40),
        term: text(12),
        units,
        components: fc.constant(components),
        rules: rulesArb(
          components.map((c) => c.itemCount),
          (i) => i,
        ),
      },
      { requiredKeys: ['v', 'code', 'units', 'components', 'rules'] },
    ),
  )
  .map((raw) => CourseStructureShareSchema.parse(raw));

// -------------------------------------------------------------- settings

export const settingsArb: fc.Arbitrary<Settings> = fc
  .record({
    schemaVersion: fc.constant(1),
    defaultUnits: units,
    defaultBenchmarks: fc.array(percent, { maxLength: 8 }),
    defaultAssumption: assumption,
    gpaTable: fc.uniqueArray(
      fc.record({
        min: percent,
        gpa: fc.double({ min: 0, max: 5, noNaN: true, noDefaultInfinity: true }).map(nz),
      }),
      { selector: (row) => row.min, maxLength: 14 },
    ),
    showGpa: fc.boolean(),
    decimals: fc.constantFrom(1, 2),
    theme: fc.constantFrom('system', 'light', 'dark'),
  })
  .map((raw) => SettingsSchema.parse(raw));

// ---------------------------------------------------------------- backup

const termSeed = fc.record(
  {
    name: text(20),
    season: fc.constantFrom('Fall', 'Winter', 'Spring'),
    year: fc.integer({ min: 2000, max: 2100 }),
    status: fc.constantFrom('active', 'archived'),
    target: percent,
    benchmarks: fc.array(percent, { maxLength: 6 }),
    lockPercent: percent,
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  },
  {
    requiredKeys: [
      'name',
      'season',
      'year',
      'status',
      'benchmarks',
      'lockPercent',
      'createdAt',
      'updatedAt',
    ],
  },
);

const MAX_TERMS = 3;
const MAX_COURSES_PER_TERM = 3;

/** Referentially consistent backup payloads: 1-3 terms, each with 0-3 of its own courses. */
export const backupDataArb: fc.Arbitrary<BackupData> = fc
  .tuple(
    uniqueIds(MAX_TERMS + MAX_TERMS * MAX_COURSES_PER_TERM),
    fc.integer({ min: 1, max: MAX_TERMS }),
    fc.array(fc.integer({ min: 0, max: MAX_COURSES_PER_TERM }), {
      minLength: MAX_TERMS,
      maxLength: MAX_TERMS,
    }),
    fc.array(courseArb, {
      minLength: MAX_TERMS * MAX_COURSES_PER_TERM,
      maxLength: MAX_TERMS * MAX_COURSES_PER_TERM,
    }),
    fc.array(termSeed, { minLength: MAX_TERMS, maxLength: MAX_TERMS }),
    fc.array(fc.boolean(), { minLength: MAX_TERMS, maxLength: MAX_TERMS }),
    settingsArb,
  )
  .map(([ids, termCount, counts, courses, seeds, lockFirst, settings]) => {
    const terms: unknown[] = [];
    const outCourses: unknown[] = [];
    for (let t = 0; t < termCount; t++) {
      const termId = ids[t] as string;
      const { lockPercent, ...seed } = seeds[t] as NonNullable<(typeof seeds)[number]>;
      const courseIds: string[] = [];
      for (let j = 0; j < (counts[t] as number); j++) {
        const slot = t * MAX_COURSES_PER_TERM + j;
        const id = ids[MAX_TERMS + slot] as string;
        courseIds.push(id);
        outCourses.push({ ...(courses[slot] as Course), id, termId });
      }
      const first = courseIds[0];
      terms.push({
        ...seed,
        id: termId,
        schemaVersion: 1,
        courseOrder: courseIds,
        lockedCourses: first !== undefined && lockFirst[t] ? { [first]: lockPercent } : {},
      });
    }
    return BackupDataSchema.parse({ terms, courses: outCourses, settings });
  });
