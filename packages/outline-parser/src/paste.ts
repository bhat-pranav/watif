import { buildComponents, confidenceOf, norm, sumWarning, type RawRow } from './build';
import type { ParseResult, ParseWarning } from './types';

const WEIGHTISH =
  /^\d+(?:\.\d+)?\s*%?(?:\s*[x×]\s*\d+)?$|^\d+(?:\.\d+)?\s*%?\s*[-–—]\s*\d+(?:\.\d+)?\s*%?$|^tbd$/i;
const TRAILING = /^(.*?\S)\s+(\d+(?:\.\d+)?\s*%.*|\d+(?:\.\d+)?\s*[x×]\s*\d+|tbd)$/i;

function rowOf(line: string): RawRow | null {
  const cells = line
    .split(/\t+|\s{2,}/)
    .map(norm)
    .filter((c) => c !== '');
  const name = cells[0];
  if (!name) return null;

  if (cells.length > 1) {
    const rest = cells.slice(1);
    // Prefer a cell with a % sign, else the last weight-looking cell.
    const weight =
      rest.find((c) => /%/.test(c) && WEIGHTISH.test(c)) ??
      [...rest].reverse().find((c) => WEIGHTISH.test(c));
    if (weight) return { name, weightText: weight };
    return /\d/.test(line) ? { name, weightText: '' } : null; // header-like rows have no digits
  }

  const m = TRAILING.exec(name);
  return m && m[1] && m[2] ? { name: m[1], weightText: m[2] } : null;
}

/** Heuristic parse of an assessment table pasted as text. Never produces rule hints. */
export function parsePasteText(input: string): ParseResult {
  const rows = input
    .split(/\r?\n/)
    .map(rowOf)
    .filter((r): r is RawRow => r !== null);
  const built = buildComponents(rows);
  const warnings: ParseWarning[] = [...built.warnings];
  if (built.components.length === 0) {
    warnings.push({
      code: 'no-table',
      message: 'No rows with a weight were found in the pasted text.',
    });
  }
  const sum = sumWarning(built.components);
  if (sum) warnings.push(sum);
  return {
    draft: { code: '', components: built.components },
    hints: [],
    warnings,
    confidence: confidenceOf(true, built.components, warnings),
  };
}
