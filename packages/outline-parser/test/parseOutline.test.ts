import { describe, expect, it } from 'vitest';
import { parseOutline } from '../src/index';
import { mseShaped, outlineHtml, parseDoc } from './fixtures';

const parse = (html: string) => parseOutline(parseDoc(html));

describe('parseOutline: table + metadata', () => {
  it('reads a clean 100% table at high confidence', () => {
    const r = parse(outlineHtml());
    expect(r.confidence).toBe('high');
    expect(r.warnings).toEqual([]);
    expect(r.draft.code).toBe('SYDE 101');
    expect(r.draft.term).toBe('Winter 2027');
    expect(r.draft.title).toBe('Test Course');
    expect(r.draft.section).toBe('Section 001');
    expect(r.draft.outlineId).toBe('abc123');
    expect(r.draft.components.map((c) => [c.name, c.weight, c.kind, c.itemCount])).toEqual([
      ['Assignments', 40, 'assignment', 1],
      ['Midterm', 20, 'midterm', 1],
      ['Final Exam', 40, 'final', 1],
    ]);
    expect(r.hints).toEqual([]);
  });

  it('ignores prose before the assessments heading and tables after it', () => {
    const r = parse(outlineHtml());
    expect(r.hints).toEqual([]);
    expect(r.draft.components).toHaveLength(3);
  });

  it('falls back to an h2 matching /assessment/i', () => {
    const r = parse(outlineHtml({ plainHeading: true }));
    expect(r.confidence).toBe('high');
    expect(r.draft.components).toHaveLength(3);
  });

  it('maps columns by header text, not index', () => {
    const r = parse(
      outlineHtml({
        headers: ['Weight (%)', 'Due Date', 'Component / Activity'],
        rows: [
          ['60', 'x', 'Assignments'],
          ['40', 'y', 'Final Exam'],
        ],
      }),
    );
    expect(r.confidence).toBe('high');
    expect(r.draft.components.map((c) => [c.name, c.weight])).toEqual([
      ['Assignments', 60],
      ['Final Exam', 40],
    ]);
  });

  it('expands "x N" weights into item counts', () => {
    const r = parse(
      outlineHtml({
        rows: [
          ['Quizzes', '', '', '5% x 4'],
          ['Final Exam', '', '', '80'],
        ],
      }),
    );
    const quizzes = r.draft.components[0];
    expect(quizzes).toMatchObject({ weight: 20, itemCount: 4, kind: 'quiz' });
    expect(r.confidence).toBe('high');
  });

  it('uses the midpoint of a range and drops to medium with a warning', () => {
    const r = parse(
      outlineHtml({
        rows: [
          ['Assignments', '', '', '10-20%'],
          ['Final Exam', '', '', '85'],
        ],
      }),
    );
    expect(r.draft.components[0]?.weight).toBe(15);
    expect(r.confidence).toBe('medium');
    expect(r.warnings.some((w) => /range/i.test(w.message))).toBe(true);
  });

  it('treats TBD as 0 with a warning at medium confidence', () => {
    const r = parse(
      outlineHtml({
        rows: [
          ['Assignments', '', '', 'TBD'],
          ['Final Exam', '', '', '100'],
        ],
      }),
    );
    expect(r.draft.components[0]?.weight).toBe(0);
    expect(r.confidence).toBe('medium');
  });

  it('is medium when weights do not sum to 100', () => {
    const r = parse(
      outlineHtml({
        rows: [
          ['Assignments', '', '', '40'],
          ['Final Exam', '', '', '50'],
        ],
      }),
    );
    expect(r.confidence).toBe('medium');
    expect(r.warnings.some((w) => w.code === 'weight-sum')).toBe(true);
  });

  it('is low when the weight column is missing', () => {
    const r = parse(
      outlineHtml({
        headers: ['Component / Activity', 'Date'],
        rows: [
          ['Assignments', 'Weekly'],
          ['Final Exam', 'TBA'],
        ],
      }),
    );
    expect(r.confidence).toBe('low');
    expect(r.draft.components).toHaveLength(2);
  });

  it('is low with an empty draft when the table is missing', () => {
    const r = parse(outlineHtml({ omitTable: true }));
    expect(r.confidence).toBe('low');
    expect(r.draft.components).toEqual([]);
    expect(r.warnings.some((w) => w.code === 'no-table')).toBe(true);
  });

  it('takes the first table after the heading and warns about extras', () => {
    const r = parse(outlineHtml({ secondTable: true }));
    expect(r.draft.components.map((c) => c.name)).toEqual(['Assignments', 'Midterm', 'Final Exam']);
    expect(r.warnings.some((w) => w.code === 'multiple-tables')).toBe(true);
    expect(r.confidence).toBe('medium');
  });

  it('keeps non-English characters and skips total rows', () => {
    const r = parse(
      outlineHtml({
        rows: [
          ['Travaux pratiques – Étude de cas', '', '', '50'],
          ['考试 Final Exam', '', '', '50'],
          ['Total', '', '', '100'],
        ],
      }),
    );
    expect(r.draft.components.map((c) => c.name)).toEqual([
      'Travaux pratiques – Étude de cas',
      '考试 Final Exam',
    ]);
    expect(r.confidence).toBe('high');
  });

  it('never executes scripts or touches the live document', () => {
    const html = outlineHtml().replace('</body>', '<script>globalThis.__pwned = 1</script></body>');
    parse(html);
    expect((globalThis as Record<string, unknown>).__pwned).toBeUndefined();
  });
});

describe('parseOutline: prose that spans sentences', () => {
  const r = parse(
    outlineHtml({
      rows: [
        ['Weekly Commentaries', '', '', '30'],
        ['Team Project', '', '', '30'],
        ['Final Exam', '', '', '40'],
      ],
      prose: [
        'There will be one commentary for each week (total 7). You will need to complete at least 5 of them (4% each). If you complete more than 5, the highest 5 scores will be counted toward your final grade.',
      ],
    }),
  );

  it('carries the component across sentences and ignores "final grade" for Final components', () => {
    expect(r.hints.filter((h) => h.type === 'bestOf')).toMatchObject([
      { componentIndex: 0, keep: 5, of: 7 },
    ]);
  });
});

describe('parseOutline: rule hints from prose', () => {
  const r = parseOutline(parseDoc(mseShaped()));

  it('imports MSE-shaped outline at medium confidence', () => {
    expect(r.confidence).toBe('medium');
    expect(r.draft.code).toBe('MSE 311');
    expect(r.draft.outlineId).toBe('nn7ek2');
    expect(r.draft.components.map((c) => [c.name, c.weight, c.kind])).toEqual([
      ['Module Reflections', 20, 'other'],
      ['Module Commentaries', 30, 'other'],
      ['Case Analyses', 20, 'assignment'],
      ['Final Team Project', 30, 'project'],
    ]);
  });

  it('suggests bestOf keep 5 of 7 for reflections and commentaries', () => {
    const best = r.hints.filter((h) => h.type === 'bestOf');
    expect(best.map((h) => [h.componentIndex, h.type === 'bestOf' && h.keep])).toEqual([
      [0, 5],
      [1, 5],
    ]);
    for (const h of best) expect(h.type === 'bestOf' && h.of).toBe(7);
  });

  it('drops "N% x M" item-count hints that only restate the best-N keep', () => {
    expect(r.hints.some((h) => h.type === 'itemCount')).toBe(false);
  });

  it('suggests item counts from "N% x M" and quotes every source sentence', () => {
    const only = parse(
      outlineHtml({
        rows: [
          ['Case Analyses', '', '', '20'],
          ['Final Exam', '', '', '80'],
        ],
        prose: ['Case Analyses are 10% x 2 = 20% in total.'],
      }),
    );
    expect(only.hints).toMatchObject([
      { type: 'itemCount', componentIndex: 0, count: 2, perItem: 10 },
    ]);
    for (const h of [...only.hints, ...r.hints]) {
      expect(h.quote.length).toBeGreaterThan(0);
      expect(h.quote.length).toBeLessThanOrEqual(200);
    }
  });

  it('flags the 6% x 5 vs 4% each mismatch, bonus and peer evaluation', () => {
    expect(r.hints.some((h) => h.type === 'bonus')).toBe(true);
    const codes = r.warnings.map((w) => w.code);
    expect(codes).toContain('conflicting-item-weights');
    expect(codes).toContain('adjustment');
  });

  it('gives every hint a unique id', () => {
    const ids = r.hints.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
