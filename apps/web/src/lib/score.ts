export type ParsedScore =
  | { ok: true; earned: number; possible: number; percent: number; preview: string }
  | { ok: false; error: string };

const NUMBER = /^(?:\d+\.?\d*|\.\d+)$/;

/**
 * Accepts `38/45`, `84`, `84%` and `8.4/10`. A bare number or a percent is a direct percentage
 * entry (possible = 100). Earned may exceed possible (bonus work); possible must be positive.
 */
export function parseScore(raw: string): ParsedScore {
  const text = raw.trim().replace(/%$/, '').trim();
  if (text === '') return { ok: false, error: 'Enter a score like 38/45 or 84%' };
  const parts = text.split('/').map((p) => p.trim());
  if (parts.length > 2) return { ok: false, error: 'Use one slash, like 38/45' };
  const [e, p] = parts;
  if (e === undefined || !NUMBER.test(e)) return { ok: false, error: 'Not a number' };
  if (parts.length === 2 && (p === undefined || !NUMBER.test(p))) {
    return { ok: false, error: 'Not a number' };
  }
  const earned = Number(e);
  const possible = parts.length === 2 ? Number(p) : 100;
  if (!(possible > 0)) return { ok: false, error: 'The total must be above 0' };
  const percent = (earned / possible) * 100;
  return {
    ok: true,
    earned,
    possible,
    percent,
    preview: `${earned}/${possible} = ${percent.toFixed(1)}%`,
  };
}
