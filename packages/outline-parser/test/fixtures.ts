// Synthetic outline pages that mimic the DOM structure only. Never put real outline text here.

export interface OutlineOptions {
  code?: string;
  term?: string;
  title?: string;
  section?: string;
  outlineId?: string;
  headers?: string[];
  rows?: string[][];
  prose?: string[];
  /** Render the heading without the id, so the /assessment/i fallback is exercised. */
  plainHeading?: boolean;
  omitTable?: boolean;
  extraTableBefore?: string;
  secondTable?: boolean;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function outlineHtml(o: OutlineOptions = {}): string {
  const headers = o.headers ?? ['Component / Activity', 'Date', 'Location', 'Weight (%)'];
  const rows = o.rows ?? [
    ['Assignments', 'Weekly', 'Learn', '40'],
    ['Midterm', 'Oct 20', 'RCH 101', '20'],
    ['Final Exam', 'TBA', 'Gym', '40'],
  ];
  const table = (rs: string[][]) =>
    `<div class="multitable-container"><table class="multitable"><thead><tr>${headers
      .map((h) => `<th>${esc(h)}</th>`)
      .join('')}</tr></thead><tbody>${rs
      .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></div>`;
  const heading = o.plainHeading
    ? '<h2>Assessments and Activities</h2>'
    : '<h2 id="assessments_amp_activities">Assessments &amp; Activities</h2>';
  const prose = (o.prose ?? [])
    .map((p) => `<div class="html-block"><p>${esc(p)}</p></div>`)
    .join('');
  return `<!doctype html><html><body>
<header class="outline-title">
  <span class="outline-courses">${esc(o.code ?? 'SYDE 101')}</span>
  <span class="outline-term">${esc(o.term ?? 'Winter 2027')}</span>
  <span class="outline-title-full">${esc(o.title ?? 'Test Course')}</span>
  <span class="outline-sections">${esc(o.section ?? 'Section 001')}</span>
</header>
<div id="local-copy-info"><a href="https://outline.uwaterloo.ca/viewer/view/${o.outlineId ?? 'abc123'}/">original</a></div>
<h2>Course Description</h2><div class="html-block"><p>Intro prose that must not produce hints. Bonus talk here is ignored.</p></div>
${o.extraTableBefore ?? ''}
${heading}
${o.omitTable ? '' : table(rows)}
${o.secondTable ? table([['Other', 'x', 'y', '100']]) : ''}
${prose}
<h2>Schedule</h2>
<div class="multitable-container"><table class="multitable"><thead><tr><th>Week</th><th>Topic</th></tr></thead><tbody><tr><td>1</td><td>Intro</td></tr></tbody></table></div>
</body></html>`;
}

export function parseDoc(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

/** Shaped like the MSE 311 example in the PRD (synthetic wording, not the real outline text). */
export const mseShaped = (): string =>
  outlineHtml({
    code: 'MSE 311',
    term: 'Spring 2025',
    title: 'Organizational Design and Technology',
    outlineId: 'nn7ek2',
    headers: ['Component / Activity', 'Due Date', 'Submission Method', 'Weight (%)'],
    rows: [
      ['Module Reflections', 'Weekly', 'Learn', '20'],
      ['Module Commentaries', 'Weekly', 'Learn', '30'],
      ['Case Analyses', 'Jun 1', 'Learn', '20'],
      ['Final Team Project', 'Aug 1', 'Learn', '30'],
    ],
    prose: [
      'Module Reflections (4% x 5 = 20%). Students complete at least 5 out of 7 reflections and the highest 5 scores will be counted.',
      'Module Commentaries are worth 6% x 5 = 30%. The best 5 of 7 commentaries count.',
      'Each commentary is graded (4% each) plus 2% for responses.',
      'Bonus points may be awarded for valuable questions.',
      'The team project grade is scaled by peer evaluation.',
    ],
  });
