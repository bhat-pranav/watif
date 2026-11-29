import { norm, type RawRow } from './build';

export interface RawAssessments {
  headers: string[];
  rows: RawRow[];
  hasWeightColumn: boolean;
  extraTables: number;
  /** Text blocks from `.html-block` elements that follow the table, before the next h2. */
  prose: string[];
}

const HEADING_ID = 'assessments_amp_activities';

function findHeading(doc: Document): Element | null {
  const byId = doc.getElementById(HEADING_ID);
  if (byId) return byId;
  for (const h of Array.from(doc.querySelectorAll('h2'))) {
    if (/assessment/i.test(h.textContent ?? '')) return h;
  }
  return null;
}

function blockText(block: Element): string[] {
  const parts = Array.from(block.querySelectorAll('p, li'))
    .map((e) => norm(e.textContent ?? ''))
    .filter((t) => t !== '');
  if (parts.length > 0) return parts;
  const whole = norm(block.textContent ?? '');
  return whole === '' ? [] : [whole];
}

function readTable(table: Element): Omit<RawAssessments, 'extraTables' | 'prose'> {
  const allRows = Array.from(table.querySelectorAll('tr'));
  const headRow = table.querySelector('thead tr') ?? allRows[0];
  const headers = headRow
    ? Array.from(headRow.querySelectorAll('th, td')).map((c) => norm(c.textContent ?? ''))
    : [];
  const bodyRows = table.querySelector('tbody')
    ? Array.from(table.querySelectorAll('tbody tr'))
    : allRows.filter((r) => r !== headRow);

  // Locate columns by header text, never by index.
  const find = (re: RegExp) => headers.findIndex((h) => re.test(h));
  const weightIdx = find(/weight/i);
  const nameIdx = Math.max(0, find(/component|activity/i));
  const dueIdx = find(/date/i);

  const rows: RawRow[] = bodyRows.map((tr) => {
    const cells = Array.from(tr.querySelectorAll('td, th')).map((c) => norm(c.textContent ?? ''));
    const due = dueIdx >= 0 ? cells[dueIdx] : undefined;
    return {
      name: cells[nameIdx] ?? '',
      weightText: weightIdx >= 0 ? (cells[weightIdx] ?? '') : null,
      ...(due ? { due } : {}),
    };
  });
  return { headers, rows, hasWeightColumn: weightIdx >= 0 };
}

/** Returns null when no assessments heading exists; rows is empty when the heading has no table. */
export function findAssessments(doc: Document): RawAssessments | null {
  const heading = findHeading(doc);
  if (!heading) return null;

  const nodes = Array.from(doc.querySelectorAll('h2, table.multitable, .html-block'));
  let i = nodes.indexOf(heading);
  if (i < 0) return null;

  let table: Element | null = null;
  let extraTables = 0;
  const prose: string[] = [];
  for (i += 1; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (!node || node.tagName === 'H2') break;
    if (node.matches('table.multitable')) {
      if (table) extraTables += 1;
      else table = node;
    } else if (table && !table.contains(node)) {
      prose.push(...blockText(node));
    }
  }
  if (!table) return { headers: [], rows: [], hasWeightColumn: false, extraTables, prose };
  return { ...readTable(table), extraTables, prose };
}
