import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CourseSchema,
  CourseStructureShareSchema,
  MAX_ENCODED_LENGTH,
  courseToShare,
  decodeShare,
  encodeShare,
  parseBackup,
  serializeBackup,
  serializeShare,
  shareToCourse,
} from '../src/index';
import { backupDataArb, courseArb, shareArb } from './arbitraries';

const RUNS = { numRuns: 1000 };

const SHARE_TOP_KEYS = new Set(['v', 'code', 'title', 'term', 'units', 'components', 'rules']);
const SHARE_COMPONENT_KEYS = new Set([
  'name',
  'weight',
  'kind',
  'isBonus',
  'itemCount',
  'itemNames',
]);
// Personal fields that must never appear anywhere in a share payload.
const FORBIDDEN_KEYS = new Set([
  'id',
  'termId',
  'score',
  'earned',
  'possible',
  'status',
  'assumedOverride',
  'relWeight',
  'dueDate',
  'benchmarks',
  'includeInAverage',
  'assumption',
]); // `source` and `target` are deliberately absent: replaceIfHigher rules use them as field names.

function allKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => allKeys(v, out));
  else if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      allKeys(v, out);
    }
  }
  return out;
}

describe('share codec round trip', () => {
  it('decode(encode(share)) deep-equals share', () => {
    fc.assert(
      fc.property(shareArb, (share) => {
        expect(decodeShare(encodeShare(share))).toEqual(share);
      }),
      RUNS,
    );
  });

  it('encodes to URL-safe base64url within the fragment limit', () => {
    fc.assert(
      fc.property(shareArb, (share) => {
        const encoded = encodeShare(share);
        expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(encoded.length).toBeLessThanOrEqual(MAX_ENCODED_LENGTH);
      }),
      RUNS,
    );
  });

  it('is deterministic regardless of input key order', () => {
    fc.assert(
      fc.property(shareArb, (share) => {
        const reversed = Object.fromEntries(Object.entries(share).reverse());
        expect(encodeShare(CourseStructureShareSchema.parse(reversed))).toBe(encodeShare(share));
      }),
      RUNS,
    );
  });
});

describe('share payloads never contain personal data', () => {
  it('courseToShare keeps only structure, whatever the course holds', () => {
    fc.assert(
      fc.property(courseArb, (course) => {
        const json: unknown = JSON.parse(serializeShare(courseToShare(course)));
        const top = json as { components: Record<string, unknown>[] };
        expect(Object.keys(top).every((k) => SHARE_TOP_KEYS.has(k))).toBe(true);
        for (const component of top.components) {
          expect(Object.keys(component).every((k) => SHARE_COMPONENT_KEYS.has(k))).toBe(true);
        }
        for (const key of allKeys(json)) expect(FORBIDDEN_KEYS.has(key)).toBe(false);
      }),
      RUNS,
    );
  });

  it('survives a full encode/decode with no score data', () => {
    fc.assert(
      fc.property(courseArb, (course) => {
        const decoded = decodeShare(encodeShare(courseToShare(course)));
        for (const key of allKeys(decoded)) expect(FORBIDDEN_KEYS.has(key)).toBe(false);
      }),
      RUNS,
    );
  });
});

describe('course <-> share', () => {
  const options = (counter = { n: 0 }) => ({
    newId: () => `n${counter.n++}`,
    termId: 'term1',
    assumption: { mode: 'courseAverage', fallback: 75 } as const,
    importedAt: '2026-01-01T00:00:00.000Z',
  });

  it('is idempotent: courseToShare(shareToCourse(courseToShare(c))) equals courseToShare(c)', () => {
    fc.assert(
      fc.property(courseArb, (course) => {
        const share = courseToShare(course);
        const rebuilt = shareToCourse(share, options());
        expect(courseToShare(rebuilt)).toEqual(share);
      }),
      RUNS,
    );
  });

  it('builds a valid course with every item pending and unscored', () => {
    fc.assert(
      fc.property(shareArb, (share) => {
        const course = CourseSchema.parse(shareToCourse(share, options()));
        expect(course.source.kind).toBe('share');
        for (const component of course.components) {
          for (const item of component.items) {
            expect(item.status).toBe('pending');
            expect(item.score).toBeUndefined();
            expect(item.assumedOverride).toBeUndefined();
          }
        }
        expect(course.target).toBeUndefined();
      }),
      RUNS,
    );
  });
});

describe('backup round trip', () => {
  const T1 = '2026-12-01T10:00:00.000Z';
  const T2 = '2027-01-15T18:30:00.000Z';
  const stripTimestamp = (text: string) =>
    text.replace(/"exportedAt": "[^"]+"/, '"exportedAt": ""');

  it('export -> import -> export is byte-identical apart from the timestamp', () => {
    fc.assert(
      fc.property(backupDataArb, (data) => {
        const first = serializeBackup(data, T1);
        const second = serializeBackup(parseBackup(first).data, T2);
        expect(stripTimestamp(second)).toBe(stripTimestamp(first));
        expect(second).not.toBe(first);
        // Same timestamp: fully byte-identical.
        expect(serializeBackup(parseBackup(first).data, T1)).toBe(first);
      }),
      RUNS,
    );
  });

  it('is independent of the order the app holds terms and courses in', () => {
    fc.assert(
      fc.property(backupDataArb, (data) => {
        const shuffled = {
          ...data,
          terms: [...data.terms].reverse(),
          courses: [...data.courses].reverse(),
        };
        expect(serializeBackup(shuffled, T1)).toBe(serializeBackup(data, T1));
      }),
      RUNS,
    );
  });
});
