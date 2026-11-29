import { describe, expect, it } from 'vitest';
import { MAX_OUTLINE_BYTES, readOutlineFile } from './readFile';

const html = `<h2 id="assessments_amp_activities">Assessments</h2>
<table class="multitable"><thead><tr><th>Component</th><th>Weight</th></tr></thead>
<tbody><tr><td>Final Exam</td><td>100</td></tr></tbody></table>`;

describe('readOutlineFile', () => {
  it('parses a .html file into a draft', async () => {
    const out = await readOutlineFile(new File([html], 'outline.html', { type: 'text/html' }));
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.name).toBe('outline.html');
      expect(out.result.draft.components.map((c) => c.name)).toEqual(['Final Exam']);
    }
  });

  it('accepts .htm case-insensitively', async () => {
    expect((await readOutlineFile(new File([html], 'OUTLINE.HTM'))).ok).toBe(true);
  });

  it('rejects other extensions', async () => {
    const out = await readOutlineFile(new File(['x'], 'outline.pdf'));
    expect(out).toMatchObject({ ok: false });
  });

  it('rejects files over 5 MB without reading them', async () => {
    const big = new File([new Uint8Array(MAX_OUTLINE_BYTES + 1)], 'big.html');
    const out = await readOutlineFile(big);
    expect(out).toMatchObject({ ok: false });
    if (!out.ok) expect(out.error).toMatch(/5 MB/);
  });

  it('does not execute scripts in the file', async () => {
    const evil = `${html}<script>globalThis.__ran = true</script>`;
    await readOutlineFile(new File([evil], 'e.html'));
    expect((globalThis as Record<string, unknown>).__ran).toBeUndefined();
  });
});
