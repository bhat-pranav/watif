import type { DraftComponent, RuleHint } from '@watif/outline-parser';
import { describe, expect, it } from 'vitest';
import { hintPatch, revertPatch, rowsFromDraft, rowToDraft, type ReviewRow } from './importDraft';

const comp = (name: string, weight: number, itemCount = 1): DraftComponent => ({
  name,
  weight,
  kind: 'other',
  isBonus: false,
  itemCount,
});

describe('rowsFromDraft / rowToDraft', () => {
  it('round-trips a draft through editable string rows', () => {
    const rows = rowsFromDraft([comp('Reflections', 20, 7), comp('Final', 80)]);
    expect(rows.map((r) => [r.name, r.weight, r.itemCount, r.keep])).toEqual([
      ['Reflections', '20', '7', ''],
      ['Final', '80', '1', ''],
    ]);
    expect(rowToDraft(rows[0] as ReviewRow)).toMatchObject({
      name: 'Reflections',
      weight: 20,
      itemCount: 7,
    });
    expect(rowToDraft(rows[0] as ReviewRow).keep).toBeUndefined();
  });

  it('keeps unparseable weight text as 0 instead of NaN', () => {
    const [row] = rowsFromDraft([comp('A', 10)]);
    expect(rowToDraft({ ...(row as ReviewRow), weight: 'abc' }).weight).toBe(0);
  });
});

describe('hintPatch', () => {
  const row = rowsFromDraft([comp('Reflections', 20)])[0] as ReviewRow;
  const base = { id: 'h1', componentIndex: 0, quote: 'q' };

  it('bestOf sets keep and grows the item count to at least "of"', () => {
    const hint: RuleHint = { ...base, type: 'bestOf', keep: 5, of: 7 };
    expect(hintPatch(hint, row)).toEqual({ keep: '5', itemCount: '7' });
  });

  it('bestOf without "of" keeps the larger of current items and keep + 1', () => {
    const hint: RuleHint = { ...base, type: 'bestOf', keep: 5 };
    expect(hintPatch(hint, row)).toEqual({ keep: '5', itemCount: '6' });
  });

  it('itemCount sets the item count', () => {
    const hint: RuleHint = { ...base, type: 'itemCount', count: 5, perItem: 4 };
    expect(hintPatch(hint, row)).toEqual({ itemCount: '5' });
  });

  it('bonus hints are informational only', () => {
    const hint: RuleHint = { ...base, type: 'bonus' };
    expect(hintPatch(hint, row)).toBeNull();
  });
});

describe('revertPatch', () => {
  const row = rowsFromDraft([comp('R', 20)])[0] as ReviewRow;

  it('restores fields that still hold what the hint wrote', () => {
    const now = { ...row, keep: '5', itemCount: '7' };
    expect(revertPatch(now, { keep: '', itemCount: '1' }, { keep: '5', itemCount: '7' })).toEqual({
      keep: '',
      itemCount: '1',
    });
  });

  it('leaves fields alone that were edited since', () => {
    const now = { ...row, keep: '4', itemCount: '7' };
    expect(revertPatch(now, { keep: '', itemCount: '1' }, { keep: '5', itemCount: '7' })).toEqual({
      itemCount: '1',
    });
  });
});
