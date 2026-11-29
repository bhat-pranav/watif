import type {
  ComponentKind,
  DraftComponent as ParsedComponent,
  RuleHint,
} from '@watif/outline-parser';
import type { DraftComponent } from './courseDraft';

/** One editable row on the review screen. Numbers are strings while the user types. */
export interface ReviewRow {
  key: number;
  name: string;
  weight: string;
  kind: ComponentKind;
  isBonus: boolean;
  itemCount: string;
  keep: string;
}

export function rowsFromDraft(components: readonly ParsedComponent[]): ReviewRow[] {
  return components.map((c, i) => ({
    key: i + 1,
    name: c.name,
    weight: String(c.weight),
    kind: c.kind,
    isBonus: c.isBonus,
    itemCount: String(c.itemCount),
    keep: '',
  }));
}

export function rowToDraft(r: ReviewRow): DraftComponent {
  const keep = Number(r.keep);
  return {
    name: r.name,
    weight: Number.isFinite(Number(r.weight)) ? Number(r.weight) : 0,
    kind: r.kind,
    isBonus: r.isBonus,
    itemCount: Math.max(1, Math.floor(Number(r.itemCount) || 1)),
    ...(r.keep.trim() !== '' && Number.isFinite(keep) ? { keep } : {}),
  };
}

/**
 * The row fields a hint would change, or null when it is informational only. Pure: the review
 * screen applies the patch only when the user switches the hint on, and restores on switch-off.
 */
export function hintPatch(hint: RuleHint, row: ReviewRow): Partial<ReviewRow> | null {
  const items = Math.max(1, Math.floor(Number(row.itemCount) || 1));
  switch (hint.type) {
    case 'bestOf':
      return {
        keep: String(hint.keep),
        itemCount: String(Math.max(items, hint.of ?? hint.keep + 1)),
      };
    case 'itemCount':
      return { itemCount: String(hint.count) };
    case 'bonus':
      return null;
  }
}

/**
 * Fields to restore when a hint is switched off: only those that still hold the value the hint
 * wrote, so edits made since (by the user or another hint) are not overwritten.
 */
export function revertPatch(
  row: ReviewRow,
  previous: Partial<ReviewRow>,
  written: Partial<ReviewRow>,
): Partial<ReviewRow> {
  const out: Partial<ReviewRow> = {};
  for (const k of Object.keys(written) as (keyof ReviewRow)[]) {
    if (row[k] === written[k] && k in previous) Object.assign(out, { [k]: previous[k] });
  }
  return out;
}
