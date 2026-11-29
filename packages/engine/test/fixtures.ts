import { CourseSchema, type AssumptionPolicy, type Course, type Rule } from '@watif/schema';

/**
 * Terse item spec:
 * - number      -> graded at that percent (earned/100)
 * - 'p'         -> pending
 * - 'x'         -> excused
 * - object      -> full control
 */
export type ItemSpec =
  | number
  | 'p'
  | 'x'
  | {
      status?: 'pending' | 'graded' | 'excused';
      score?: number | [earned: number, possible: number];
      override?: number;
      rel?: number;
      id?: string;
    };

export type ComponentSpec = {
  id: string;
  weight: number;
  items: ItemSpec[];
  bonus?: boolean;
  kind?: Course['components'][number]['kind'];
  custom?: boolean;
};

export const comp = (
  id: string,
  weight: number,
  items: ItemSpec[],
  opts: Omit<ComponentSpec, 'id' | 'weight' | 'items'> = {},
): ComponentSpec => ({ id, weight, items, ...opts });

function buildItem(spec: ItemSpec, id: string): Record<string, unknown> {
  if (typeof spec === 'number') {
    return { id, name: id, status: 'graded', score: { earned: spec, possible: 100 } };
  }
  if (spec === 'p') return { id, name: id, status: 'pending' };
  if (spec === 'x') return { id, name: id, status: 'excused' };
  const itemId = spec.id ?? id;
  const item: Record<string, unknown> = {
    id: itemId,
    name: itemId,
    status: spec.status ?? (spec.score === undefined ? 'pending' : 'graded'),
  };
  if (spec.score !== undefined) {
    item['score'] =
      typeof spec.score === 'number'
        ? { earned: spec.score, possible: 100 }
        : { earned: spec.score[0], possible: spec.score[1] };
  }
  if (spec.override !== undefined) item['assumedOverride'] = spec.override;
  if (spec.rel !== undefined) item['relWeight'] = spec.rel;
  return item;
}

/** Builds a course and validates it through the real schema, so fixtures are valid persisted shapes. */
export function course(opts: {
  components: ComponentSpec[];
  rules?: Rule[];
  assumption: AssumptionPolicy;
  id?: string;
  code?: string;
  units?: number;
  includeInAverage?: boolean;
}): Course {
  return CourseSchema.parse({
    id: opts.id ?? 'c1',
    termId: 't1',
    schemaVersion: 1,
    code: opts.code ?? 'TEST 101',
    units: opts.units ?? 0.5,
    includeInAverage: opts.includeInAverage ?? true,
    assumption: opts.assumption,
    components: opts.components.map((c) => ({
      id: c.id,
      name: c.id,
      weight: c.weight,
      kind: c.kind ?? 'other',
      isBonus: c.bonus ?? false,
      itemWeighting: c.custom ? 'custom' : 'equal',
      items: c.items.map((s, i) => buildItem(s, `${c.id}-${i}`)),
    })),
    rules: opts.rules ?? [],
    source: { kind: 'manual' },
  });
}

export const AVG75: AssumptionPolicy = { mode: 'courseAverage', fallback: 75 };
export const fixed = (value: number): AssumptionPolicy => ({ mode: 'fixed', value });

/** Returns a copy of the course with one item's assumedOverride set. */
export function withOverride(c: Course, itemId: string, value: number): Course {
  return {
    ...c,
    components: c.components.map((k) => ({
      ...k,
      items: k.items.map((it) => (it.id === itemId ? { ...it, assumedOverride: value } : it)),
    })),
  };
}
