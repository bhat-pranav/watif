import { describe, expect, it } from 'vitest';
import { parseScore } from './score';

describe('parseScore', () => {
  it.each([
    ['38/45', 38, 45],
    ['84', 84, 100],
    ['84%', 84, 100],
    ['8.4/10', 8.4, 10],
    ['  72.5 ', 72.5, 100],
    ['0', 0, 100],
    ['105/100', 105, 100],
  ])('parses %s', (raw, earned, possible) => {
    const r = parseScore(raw);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.earned).toBe(earned);
      expect(r.possible).toBe(possible);
      expect(r.percent).toBeCloseTo((earned / possible) * 100, 9);
    }
  });

  it.each(['', '   ', 'abc', '0/0', '5/0', '-3', '-3/10', '1/2/3', '12%%', '/5'])(
    'rejects %j',
    (raw) => {
      expect(parseScore(raw).ok).toBe(false);
    },
  );

  it('previews the parsed value', () => {
    const r = parseScore('38/45');
    expect(r.ok && r.preview).toBe('38/45 = 84.4%');
  });
});
