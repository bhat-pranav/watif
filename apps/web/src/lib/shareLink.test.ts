import { CourseSchema, parseShareFragment, type Course } from '@watif/schema';
import { describe, expect, it } from 'vitest';
import { buildCourse } from './courseDraft';
import { extractShareCode, makeShareLink } from './shareLink';

let n = 0;
const id = () => `id${++n}`;

function gradedCourse(): Course {
  const base = buildCourse(
    't1',
    {
      code: 'SYDE 292',
      title: 'Systems',
      units: 0.5,
      components: [
        { name: 'Quizzes', weight: 20, kind: 'quiz', isBonus: false, itemCount: 5, keep: 4 },
        { name: 'Final', weight: 80, kind: 'final', isBonus: false, itemCount: 1 },
      ],
    },
    id,
  );
  const first = base.components[0]!.items[0]!;
  return CourseSchema.parse({
    ...base,
    target: 88,
    components: base.components.map((k, i) =>
      i === 0
        ? {
            ...k,
            items: k.items.map((it) =>
              it.id === first.id
                ? { ...it, status: 'graded', score: { earned: 47, possible: 50 } }
                : { ...it, assumedOverride: 91 },
            ),
          }
        : k,
    ),
  });
}

describe('share links', () => {
  it('round-trips structure and carries no scores, targets or ids', () => {
    const course = gradedCourse();
    const link = makeShareLink(course, 'Winter 2027', 'https://watif.example');
    expect(link.startsWith('https://watif.example/s#')).toBe(true);
    const share = parseShareFragment(new URL(link).hash);
    expect(share.code).toBe('SYDE 292');
    expect(share.components.map((c) => c.name)).toEqual(['Quizzes', 'Final']);
    const json = JSON.stringify(share);
    for (const word of ['score', 'earned', 'possible', 'assumed', 'target', 'status', 'id1']) {
      expect(json).not.toContain(word);
    }
  });

  it('extractShareCode accepts a raw code, a #code and a full link', () => {
    const link = makeShareLink(gradedCourse(), undefined, 'https://a.test');
    const code = new URL(link).hash.slice(1);
    expect(extractShareCode(code)).toBe(code);
    expect(extractShareCode(`#${code}`)).toBe(code);
    expect(extractShareCode(`  ${link}  `)).toBe(code);
  });

  it('extractShareCode rejects empty and non-code input', () => {
    expect(extractShareCode('')).toBeNull();
    expect(extractShareCode('hello world!')).toBeNull();
    expect(extractShareCode('https://a.test/s')).toBeNull();
  });
});
