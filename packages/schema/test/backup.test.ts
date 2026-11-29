import { describe, expect, it } from 'vitest';
import {
  BackupError,
  CURRENT_SCHEMA_VERSION,
  defaultSettings,
  migrateBackup,
  parseBackup,
  serializeBackup,
  type BackupData,
} from '../src/index';

const NOW = '2026-12-01T10:00:00.000Z';

const term = (id: string, courseOrder: string[], extra: Record<string, unknown> = {}) => ({
  id,
  schemaVersion: 1,
  name: 'Fall 2026',
  season: 'Fall',
  year: 2026,
  status: 'active',
  courseOrder,
  benchmarks: [70, 80],
  lockedCourses: {},
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-09-01T00:00:00.000Z',
  ...extra,
});

const course = (id: string, termId: string) => ({
  id,
  termId,
  schemaVersion: 1,
  code: 'SYDE 292',
  units: 0.5,
  includeInAverage: true,
  assumption: { mode: 'courseAverage', fallback: 75 },
  components: [
    {
      id: `${id}k`,
      name: 'Final',
      weight: 100,
      kind: 'final',
      isBonus: false,
      itemWeighting: 'equal',
      items: [{ id: `${id}i`, name: 'Final', status: 'pending' }],
    },
  ],
  rules: [],
  source: { kind: 'manual' },
});

function backup(data: Record<string, unknown>, root: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'watif-backup',
    schemaVersion: 1,
    exportedAt: NOW,
    data: { terms: [], courses: [], settings: defaultSettings, ...data },
    ...root,
  });
}

function expectBackupError(fn: () => unknown, code: string): BackupError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(BackupError);
    expect((error as BackupError).code).toBe(code);
    return error as BackupError;
  }
  throw new Error(`expected BackupError(${code}) but nothing was thrown`);
}

describe('parseBackup', () => {
  it('accepts an empty backup', () => {
    const parsed = parseBackup(backup({}));
    expect(parsed.data.terms).toEqual([]);
    expect(parsed.data.settings).toEqual(defaultSettings);
  });

  it('accepts terms with their courses', () => {
    const text = backup({
      terms: [term('t1', ['c1', 'c2']), term('t2', [])],
      courses: [course('c1', 't1'), course('c2', 't1')],
    });
    expect(parseBackup(text).data.courses).toHaveLength(2);
  });

  it('rejects text that is not JSON', () => {
    expectBackupError(() => parseBackup('{nope'), 'invalid-json');
    expectBackupError(() => parseBackup(''), 'invalid-json');
  });

  it('rejects the wrong format marker and non-object roots', () => {
    expectBackupError(
      () => parseBackup(backup({}, { format: 'something-else' })),
      'invalid-backup',
    );
    expectBackupError(() => parseBackup('[]'), 'invalid-backup');
    expectBackupError(() => parseBackup('null'), 'invalid-backup');
  });

  it('rejects a backup from a newer schema version with a clear error', () => {
    const error = expectBackupError(
      () => parseBackup(backup({}, { schemaVersion: CURRENT_SCHEMA_VERSION + 1 })),
      'newer-version',
    );
    expect(error.message).toMatch(/newer version/i);
  });

  it('rejects missing, zero, fractional and non-numeric versions', () => {
    for (const schemaVersion of [undefined, 0, 1.5, '1']) {
      expectBackupError(() => parseBackup(backup({}, { schemaVersion })), 'invalid-backup');
    }
  });

  it('rejects a course whose term does not exist', () => {
    const text = backup({ terms: [term('t1', [])], courses: [course('c1', 'ghost')] });
    expectBackupError(() => parseBackup(text), 'invalid-backup');
  });

  it('rejects duplicate term ids and duplicate course ids', () => {
    expectBackupError(
      () => parseBackup(backup({ terms: [term('t1', []), term('t1', [])] })),
      'invalid-backup',
    );
    expectBackupError(
      () =>
        parseBackup(
          backup({
            terms: [term('t1', ['c1'])],
            courses: [course('c1', 't1'), course('c1', 't1')],
          }),
        ),
      'invalid-backup',
    );
  });

  it('rejects courseOrder entries that are missing or belong to another term', () => {
    expectBackupError(
      () => parseBackup(backup({ terms: [term('t1', ['ghost'])] })),
      'invalid-backup',
    );
    expectBackupError(
      () =>
        parseBackup(
          backup({
            terms: [term('t1', ['c1']), term('t2', ['c1'])],
            courses: [course('c1', 't1')],
          }),
        ),
      'invalid-backup',
    );
  });

  it('rejects a course that is missing from its term courseOrder', () => {
    const text = backup({ terms: [term('t1', [])], courses: [course('c1', 't1')] });
    expectBackupError(() => parseBackup(text), 'invalid-backup');
  });

  it('rejects lockedCourses that point outside the term', () => {
    const text = backup({ terms: [term('t1', [], { lockedCourses: { ghost: 80 } })] });
    expectBackupError(() => parseBackup(text), 'invalid-backup');
  });

  it('reports precise, capped issues for hostile files', () => {
    const bad = course('c1', 't1');
    bad.components[0]!.weight = 500;
    const error = expectBackupError(
      () => parseBackup(backup({ terms: [term('t1', ['c1'])], courses: [bad] })),
      'invalid-backup',
    );
    expect(error.issues.length).toBeGreaterThan(0);
    expect(error.issues.length).toBeLessThanOrEqual(10);
    expect(error.issues.join('\n')).toContain('weight');
  });

  it('never treats markup in names as anything but text', () => {
    const c = course('c1', 't1');
    c.code = '<img src=x onerror=alert(1)>';
    const parsed = parseBackup(backup({ terms: [term('t1', ['c1'])], courses: [c] }));
    expect(parsed.data.courses[0]?.code).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('serializeBackup', () => {
  const data: BackupData = parseBackup(
    backup({
      terms: [term('t2', ['c2']), term('t1', ['c1'])],
      courses: [course('c2', 't2'), course('c1', 't1')],
    }),
  ).data;

  it('writes a stable envelope ending in a newline, with LF line endings', () => {
    const text = serializeBackup(data, NOW);
    const json = JSON.parse(text) as Record<string, unknown>;
    expect(json['format']).toBe('watif-backup');
    expect(json['schemaVersion']).toBe(CURRENT_SCHEMA_VERSION);
    expect(json['exportedAt']).toBe(NOW);
    expect(text.endsWith('\n')).toBe(true);
    expect(text).not.toContain('\r');
  });

  it('sorts collections so output does not depend on in-memory order', () => {
    const json = JSON.parse(serializeBackup(data, NOW)) as {
      data: { terms: { id: string }[]; courses: { id: string }[] };
    };
    expect(json.data.courses.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(json.data.terms).toHaveLength(2);
  });

  it('refuses to write data that does not validate', () => {
    const broken = { ...data, courses: [{ ...data.courses[0]!, termId: 'ghost' }] };
    expect(() => serializeBackup(broken, NOW)).toThrow();
  });
});

describe('migrateBackup', () => {
  it('passes the current version through untouched', () => {
    const raw = { schemaVersion: CURRENT_SCHEMA_VERSION, data: {} };
    expect(migrateBackup(raw)).toEqual(raw);
  });
});
