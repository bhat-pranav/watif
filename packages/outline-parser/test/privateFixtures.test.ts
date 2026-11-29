import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseOutline } from '../src/index';

// Real outlines live in the git-ignored fixtures/private/ and are never committed.
// Drop MSE 311 as mse311.html there to check it imports at `medium` with the right hints.
const dir = join(import.meta.dirname, '..', 'fixtures', 'private');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.html?$/i.test(f)) : [];

describe.skipIf(files.length === 0)('private real outlines', () => {
  for (const f of files) {
    it(`${f} parses with an assessments table`, () => {
      const doc = new DOMParser().parseFromString(readFileSync(join(dir, f), 'utf8'), 'text/html');
      const r = parseOutline(doc);
      expect(r.draft.components.length).toBeGreaterThan(0);
      expect(r.confidence).not.toBe('low');
    });
  }

  it.skipIf(!files.includes('mse311.html'))('mse311.html is medium with bestOf-5 hints', () => {
    const doc = new DOMParser().parseFromString(
      readFileSync(join(dir, 'mse311.html'), 'utf8'),
      'text/html',
    );
    const r = parseOutline(doc);
    expect(r.confidence).toBe('medium');
    expect(r.draft.components).toHaveLength(4);
    const best = r.hints.flatMap((h) => (h.type === 'bestOf' ? [[h.componentIndex, h.keep]] : []));
    expect(best).toEqual(
      expect.arrayContaining([
        [0, 5],
        [1, 5],
      ]),
    );
    expect(r.warnings.map((w) => w.code)).toContain('conflicting-item-weights');
  });
});
