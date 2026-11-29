import { clampForDisplay, type CourseSolveResult, type Decimals } from '@watif/engine';

/** Display a raw engine percent: clamped to [0, 100], "—" when there is no value. */
export function pct(n: number | null | undefined, decimals: Decimals): string {
  if (n === null || n === undefined) return '—';
  return `${clampForDisplay(n).toFixed(decimals)}%`;
}

/** Plain-language copy for each solver status (PRD "Course target solver" table). */
export function solveCopy(r: CourseSolveResult, decimals: Decimals, scope: string): string {
  switch (r.status) {
    case 'secured':
      return 'Locked in, even with 0 on everything left.';
    case 'achievable':
      return `Need ${r.required.toFixed(decimals)}% on ${scope}.`;
    case 'impossible':
      return `Out of reach. Max possible is ${pct(r.max, decimals)}.`;
    case 'noRemaining':
      return `Course complete: ${pct(r.grade, decimals)}.`;
  }
}

export function statusLabel(s: 'none' | 'onTrack' | 'atRisk' | 'impossible'): string {
  return {
    none: 'No target',
    onTrack: '✓ On track',
    atRisk: '! At risk',
    impossible: '✕ Out of reach',
  }[s];
}
