import { kindFromName } from './kind';
import type { Confidence, DraftComponent, ParseWarning } from './types';
import { parseWeight } from './weights';

export const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

export interface RawRow {
  name: string;
  /** null when the table has no weight column. */
  weightText: string | null;
  due?: string;
}

const isTotalRow = (name: string) => /^(course\s+)?total$/i.test(name);

export function buildComponents(rows: readonly RawRow[]): {
  components: DraftComponent[];
  warnings: ParseWarning[];
} {
  const components: DraftComponent[] = [];
  const warnings: ParseWarning[] = [];
  for (const row of rows) {
    const name = norm(row.name);
    if (name === '' || isTotalRow(name)) continue;
    const parsed = row.weightText === null ? { weight: 0 } : parseWeight(row.weightText);
    if (parsed.warning) {
      const code = /range/i.test(parsed.warning) ? 'weight-range' : 'weight-missing';
      warnings.push({ code, message: `${name}: ${parsed.warning}` });
    }
    const due = row.due ? norm(row.due) : '';
    components.push({
      name,
      weight: parsed.weight,
      kind: kindFromName(name),
      isBonus: /\bbonus\b/i.test(name),
      itemCount: parsed.itemCount ?? 1,
      ...(due ? { dueDate: due } : {}),
    });
  }
  return { components, warnings };
}

export function weightSum(components: readonly DraftComponent[]): number {
  return components.reduce((s, c) => (c.isBonus ? s : s + c.weight), 0);
}

/** Adds a weight-sum warning when the non-bonus total is not 100 ± 0.5. */
export function sumWarning(components: readonly DraftComponent[]): ParseWarning | null {
  if (components.length === 0) return null;
  const sum = weightSum(components);
  if (Math.abs(sum - 100) <= 0.5) return null;
  return { code: 'weight-sum', message: `Weights total ${sum}%, not 100%.` };
}

/** high: table found, no warnings, weights sum to 100. medium: warnings. low: no usable table. */
export function confidenceOf(
  usable: boolean,
  components: readonly DraftComponent[],
  warnings: readonly ParseWarning[],
): Confidence {
  if (!usable || components.length === 0) return 'low';
  return warnings.length === 0 ? 'high' : 'medium';
}
