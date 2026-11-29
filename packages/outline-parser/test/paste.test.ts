import { describe, expect, it } from 'vitest';
import { parsePasteText } from '../src/index';

describe('parsePasteText', () => {
  it('splits tab-separated rows and ignores the header and total', () => {
    const r = parsePasteText(
      [
        'Component\tDate\tWeight',
        'Assignments\tWeekly\t40%',
        'Midterm\tOct 20\t20%',
        'Final Exam\tTBA\t40%',
        'Total\t\t100%',
      ].join('\n'),
    );
    expect(r.draft.components.map((c) => [c.name, c.weight, c.kind])).toEqual([
      ['Assignments', 40, 'assignment'],
      ['Midterm', 20, 'midterm'],
      ['Final Exam', 40, 'final'],
    ]);
    expect(r.confidence).toBe('high');
  });

  it('splits on 2+ spaces and handles "x N"', () => {
    const r = parsePasteText('Quizzes   5% x 4\nFinal Exam   80');
    expect(r.draft.components[0]).toMatchObject({ name: 'Quizzes', weight: 20, itemCount: 4 });
    expect(r.draft.components[1]).toMatchObject({ name: 'Final Exam', weight: 80 });
  });

  it('falls back to "name 30%" on single-space lines', () => {
    const r = parsePasteText('Midterm 30%\nFinal Exam 70%');
    expect(r.draft.components.map((c) => [c.name, c.weight])).toEqual([
      ['Midterm', 30],
      ['Final Exam', 70],
    ]);
  });

  it('is medium when the sum is off and low when nothing parses', () => {
    expect(parsePasteText('Midterm 30%\nFinal Exam 60%').confidence).toBe('medium');
    const empty = parsePasteText('   \n\n');
    expect(empty.confidence).toBe('low');
    expect(empty.draft.components).toEqual([]);
  });

  it('never produces rule hints', () => {
    expect(parsePasteText('Quizzes 20%\nFinal 80%').hints).toEqual([]);
  });
});
