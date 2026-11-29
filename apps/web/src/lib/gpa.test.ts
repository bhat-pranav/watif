import { defaultSettings } from '@watif/schema';
import { describe, expect, it } from 'vitest';
import { gpaFor, meanGpa } from './gpa';

const table = defaultSettings.gpaTable;

describe('gpaFor (PRD default table)', () => {
  it.each([
    [100, 4.0],
    [90, 4.0],
    [89.9, 3.9],
    [85, 3.9],
    [84.99, 3.7],
    [80, 3.7],
    [77, 3.3],
    [73, 3.0],
    [70, 2.7],
    [67, 2.3],
    [63, 2.0],
    [60, 1.7],
    [57, 1.3],
    [53, 1.0],
    [50, 0.7],
    [49.9, 0.0],
    [0, 0.0],
  ])('%s%% -> %s', (percent, gpa) => {
    expect(gpaFor(percent, table)).toBe(gpa);
  });

  it('works on an unsorted custom table', () => {
    const custom = [
      { min: 50, gpa: 1 },
      { min: 80, gpa: 4 },
      { min: 0, gpa: 0 },
    ];
    expect(gpaFor(79.9, custom)).toBe(1);
    expect(gpaFor(80, custom)).toBe(4);
  });

  it('returns 0 below every threshold and for an empty table', () => {
    expect(gpaFor(10, [{ min: 50, gpa: 1 }])).toBe(0);
    expect(gpaFor(90, [])).toBe(0);
  });
});

describe('meanGpa', () => {
  it('is the unit-weighted mean of per-course GPAs, not the GPA of the mean grade', () => {
    // 0.5 u at 90 (4.0) and 1.0 u at 50 (0.7): (2.0 + 0.7) / 1.5 = 1.8
    // GPA of the mean grade (63.3) would be 2.0, so the two differ.
    const got = meanGpa(
      [
        { units: 0.5, grade: 90 },
        { units: 1, grade: 50 },
      ],
      table,
    );
    expect(got).toBeCloseTo(1.8, 9);
  });

  it('is null with no graded course', () => {
    expect(meanGpa([], table)).toBeNull();
    expect(meanGpa([{ units: 0.5, grade: null }], table)).toBeNull();
  });
});
