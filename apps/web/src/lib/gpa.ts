import type { Settings } from '@watif/schema';

type GpaTable = Settings['gpaTable'];

/** Unofficial 4.0 lookup: the row with the highest `min` that the percent reaches; 0 below all. */
export function gpaFor(percent: number, table: GpaTable): number {
  let best: { min: number; gpa: number } | undefined;
  for (const row of table) {
    if (percent >= row.min && (best === undefined || row.min > best.min)) best = row;
  }
  return best?.gpa ?? 0;
}

/** Unit-weighted mean of per-course GPAs; courses without a grade are skipped. */
export function meanGpa(
  courses: readonly { units: number; grade: number | null }[],
  table: GpaTable,
): number | null {
  let sum = 0;
  let units = 0;
  for (const c of courses) {
    if (c.grade === null) continue;
    sum += c.units * gpaFor(c.grade, table);
    units += c.units;
  }
  return units > 0 ? sum / units : null;
}
