import { describe, expect, it } from 'vitest';
import { kindFromName } from '../src/kind';
import { parseWeight } from '../src/weights';

describe('parseWeight', () => {
  it.each([
    ['20%', 20],
    ['20', 20],
    [' 12.5 % ', 12.5],
  ])('parses %j as %d', (text, weight) => {
    expect(parseWeight(text)).toEqual({ weight });
  });

  it('expands "10% x 2" to 20 with 2 items', () => {
    expect(parseWeight('10% x 2')).toEqual({ weight: 20, itemCount: 2 });
    expect(parseWeight('4 × 5')).toEqual({ weight: 20, itemCount: 5 });
  });

  it('takes the midpoint of a range and warns', () => {
    const r = parseWeight('10-20%');
    expect(r.weight).toBe(15);
    expect(r.warning).toMatch(/range/i);
  });

  it.each(['TBD', '', '  ', 'n/a', 'see prose'])('treats %j as 0 with a warning', (text) => {
    const r = parseWeight(text);
    expect(r.weight).toBe(0);
    expect(r.warning).toBeTruthy();
  });
});

describe('kindFromName', () => {
  it.each([
    ['Final Exam', 'final'],
    ['Midterm 1', 'midterm'],
    ['Test 2', 'midterm'],
    ['Weekly Quizzes', 'quiz'],
    ['Lab Reports', 'lab'],
    ['Assignments', 'assignment'],
    ['Problem Sets', 'assignment'],
    ['Case Analyses', 'assignment'],
    ['Final Team Project', 'project'],
    ['Design Report', 'project'],
    ['Class Participation', 'participation'],
    ['Discussion Posts', 'participation'],
    ['Module Reflections', 'other'],
    ['Module Commentaries', 'other'],
  ])('%s -> %s', (name, kind) => {
    expect(kindFromName(name)).toBe(kind);
  });
});
