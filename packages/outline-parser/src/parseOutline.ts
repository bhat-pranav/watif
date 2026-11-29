import { buildComponents, confidenceOf, norm, sumWarning } from './build';
import { extractHints } from './hints';
import { findAssessments } from './table';
import type { CourseDraft, ParseResult, ParseWarning } from './types';

const text = (doc: Document, selector: string): string | undefined => {
  const t = norm(doc.querySelector(selector)?.textContent ?? '');
  return t === '' ? undefined : t;
};

function outlineIdOf(doc: Document): string | undefined {
  const href = doc
    .querySelector('#local-copy-info a[href*="outline.uwaterloo.ca/viewer/view/"]')
    ?.getAttribute('href');
  return href?.match(/\/viewer\/view\/([A-Za-z0-9]+)/)?.[1];
}

/**
 * Parse an Outline offline-copy page. Pure DOM reads: no network, no mutation, and the caller
 * must build `doc` with DOMParser so scripts never run.
 */
export function parseOutline(doc: Document): ParseResult {
  const warnings: ParseWarning[] = [];
  const assessments = findAssessments(doc);

  const title = text(doc, 'header.outline-title .outline-title-full');
  const section = text(doc, 'header.outline-title .outline-sections');
  const term = text(doc, 'header.outline-title .outline-term');
  const outlineId = outlineIdOf(doc);
  const base: Omit<CourseDraft, 'components'> = {
    code: text(doc, 'header.outline-title .outline-courses') ?? '',
    ...(title ? { title } : {}),
    ...(section ? { section } : {}),
    ...(term ? { term } : {}),
    ...(outlineId ? { outlineId } : {}),
  };

  if (!assessments || (assessments.rows.length === 0 && assessments.headers.length === 0)) {
    warnings.push({ code: 'no-table', message: 'Could not find the assessments table.' });
    return { draft: { ...base, components: [] }, hints: [], warnings, confidence: 'low' };
  }

  if (!assessments.hasWeightColumn) {
    warnings.push({ code: 'no-weight-column', message: 'The table has no weight column.' });
  }
  if (assessments.extraTables > 0) {
    warnings.push({
      code: 'multiple-tables',
      message: 'More than one table follows the heading; using the first.',
    });
  }

  const built = buildComponents(assessments.rows);
  warnings.push(...built.warnings);
  const sum = sumWarning(built.components);
  if (sum && assessments.hasWeightColumn) warnings.push(sum);

  const extracted = extractHints(assessments.prose, built.components);
  warnings.push(...extracted.warnings);

  return {
    draft: { ...base, components: built.components },
    hints: extracted.hints,
    warnings,
    confidence: confidenceOf(assessments.hasWeightColumn, built.components, warnings),
  };
}
