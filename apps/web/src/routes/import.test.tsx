import { parseOutline, parsePasteText, type ParseResult } from '@watif/outline-parser';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { resetStoreForTests, useStore } from '../store';
import { useImportQueue } from '../store/importQueue';

const OUTLINE = `<header class="outline-title"><span class="outline-courses">MSE 311</span></header>
<div id="local-copy-info"><a href="https://outline.uwaterloo.ca/viewer/view/nn7ek2/">o</a></div>
<h2 id="assessments_amp_activities">Assessments</h2>
<div class="multitable-container"><table class="multitable"><thead><tr><th>Component / Activity</th><th>Weight (%)</th></tr></thead><tbody>
<tr><td>Module Reflections</td><td>20</td></tr>
<tr><td>Final Exam</td><td>80</td></tr></tbody></table></div>
<div class="html-block"><p>Module Reflections (4% x 5 = 20%). Complete at least 5 out of 7 reflections; the highest 5 scores will be counted.</p></div>
<div class="html-block"><p>Bonus marks may be offered.</p></div>`;

const outlineResult = (): ParseResult =>
  parseOutline(new DOMParser().parseFromString(OUTLINE, 'text/html'));

let termId = '';

beforeEach(async () => {
  await resetStoreForTests();
  useImportQueue.getState().clear();
  await useStore.getState().hydrate();
  termId = (await useStore.getState().createTerm({ season: 'Winter', year: 2027 })).id;
});
afterEach(cleanup);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('Add course hub', () => {
  it('offers file, paste, share and manual', async () => {
    renderAt(`/t/${termId}/add`);
    expect(await screen.findByRole('heading', { name: 'Outline HTML file' })).toBeTruthy();
    expect(screen.getByLabelText('Outline HTML files')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Paste a table' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Build manually' })).toBeTruthy();
    expect(screen.getByLabelText('Share link or code')).toBeTruthy();
  });

  it('reads a dropped outline file and lands on review', async () => {
    renderAt(`/t/${termId}/add`);
    const input = await screen.findByLabelText('Outline HTML files');
    const file = new File([OUTLINE], 'mse311.html', { type: 'text/html' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('heading', { name: 'Review import' })).toBeTruthy();
    expect((screen.getByLabelText('Course code') as HTMLInputElement).value).toBe('MSE 311');
  });

  it('reports a rejected file and offers to continue with the good ones', async () => {
    renderAt(`/t/${termId}/add`);
    const input = await screen.findByLabelText('Outline HTML files');
    fireEvent.change(input, {
      target: {
        files: [new File([OUTLINE], 'ok.html'), new File(['x'], 'notes.pdf')],
      },
    });
    expect(await screen.findByText(/notes\.pdf/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue with 1 file' }));
    expect(await screen.findByRole('heading', { name: 'Review import' })).toBeTruthy();
  });
});

describe('Paste import', () => {
  it('parses pasted text and goes to review', async () => {
    renderAt(`/t/${termId}/add/paste`);
    fireEvent.change(await screen.findByLabelText('Assessment table'), {
      target: { value: 'Midterm 30%\nFinal Exam 70%' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(await screen.findByRole('heading', { name: 'Review import' })).toBeTruthy();
    expect((screen.getByLabelText('Component 1 name') as HTMLInputElement).value).toBe('Midterm');
  });

  it('shows an error when nothing parses', async () => {
    renderAt(`/t/${termId}/add/paste`);
    fireEvent.change(await screen.findByLabelText('Assessment table'), {
      target: { value: 'hello world' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

describe('Import review', () => {
  const enqueue = (...items: { label: string; result: ParseResult }[]) =>
    useImportQueue.getState().start(items.map((i) => ({ kind: 'outline-html' as const, ...i })));

  it('shows hints switched off, and applying one fills best-N and items', async () => {
    enqueue({ label: 'mse311.html', result: outlineResult() });
    renderAt(`/t/${termId}/add/review`);
    const toggle = (await screen.findByRole('checkbox', {
      name: /Count best 5 of 7/,
    })) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect((screen.getByLabelText('Component 1 best N') as HTMLInputElement).value).toBe('');

    fireEvent.click(toggle);
    expect((screen.getByLabelText('Component 1 best N') as HTMLInputElement).value).toBe('5');
    expect((screen.getByLabelText('Component 1 items') as HTMLInputElement).value).toBe('7');

    fireEvent.click(toggle);
    expect((screen.getByLabelText('Component 1 best N') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Component 1 items') as HTMLInputElement).value).toBe('1');
  });

  it('ticking every hint keeps a bestOf rule of 5 over 7 items after save', async () => {
    enqueue({ label: 'mse311.html', result: outlineResult() });
    renderAt(`/t/${termId}/add/review`);
    for (const box of await screen.findAllByRole('checkbox', { name: /Count best|items of/ })) {
      fireEvent.click(box);
    }
    expect(screen.queryByRole('note')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save course' }));
    await waitFor(() => {
      const [course] = Object.values(useStore.getState().courses);
      expect(course?.components[0]?.items).toHaveLength(7);
      expect(course?.rules).toMatchObject([{ type: 'bestOf', keep: 5 }]);
    });
  });

  it('warns when best N is not below the item count', async () => {
    enqueue({ label: 'mse311.html', result: outlineResult() });
    renderAt(`/t/${termId}/add/review`);
    fireEvent.change(await screen.findByLabelText('Component 1 best N'), {
      target: { value: '1' },
    });
    expect(screen.getByRole('note')).toBeTruthy();
  });

  it('quotes the source sentence for each hint', async () => {
    enqueue({ label: 'mse311.html', result: outlineResult() });
    renderAt(`/t/${termId}/add/review`);
    expect(await screen.findByText(/highest 5 scores will be counted/)).toBeTruthy();
  });

  it('blocks save until weights total 100 or "save anyway" is ticked', async () => {
    enqueue({ label: 'Pasted text', result: parsePasteText('Midterm 30%\nFinal Exam 60%') });
    renderAt(`/t/${termId}/add/review`);
    fireEvent.change(await screen.findByLabelText('Course code'), { target: { value: 'SYDE 1' } });
    const save = screen.getByRole('button', { name: 'Save course' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Save anyway'));
    expect(save.disabled).toBe(false);
  });

  it('saves with the import source and no raw HTML, then opens the course', async () => {
    enqueue({ label: 'mse311.html', result: outlineResult() });
    renderAt(`/t/${termId}/add/review`);
    fireEvent.click(await screen.findByRole('button', { name: 'Save course' }));
    await waitFor(() => {
      const [course] = Object.values(useStore.getState().courses);
      expect(course?.code).toBe('MSE 311');
      expect(course?.source.kind).toBe('outline-html');
      expect(course?.source.outlineId).toBe('nn7ek2');
      expect(course?.source.importedAt).toBeTruthy();
      expect(JSON.stringify(course)).not.toContain('html-block');
    });
    expect(await screen.findByRole('heading', { name: /MSE 311/ })).toBeTruthy();
  });

  it('walks a multi-file queue: "1 of 2", skip, then the dashboard', async () => {
    enqueue(
      { label: 'a.html', result: outlineResult() },
      { label: 'b.html', result: outlineResult() },
    );
    renderAt(`/t/${termId}/add/review`);
    expect(await screen.findByText(/1 of 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save course' }));
    expect(await screen.findByText(/2 of 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip this file' }));
    expect(await screen.findByRole('heading', { name: 'Winter 2027' })).toBeTruthy();
    expect(Object.keys(useStore.getState().courses)).toHaveLength(1);
  });

  it('says there is nothing to review when the queue is empty', async () => {
    renderAt(`/t/${termId}/add/review`);
    expect(await screen.findByText('Nothing to review.')).toBeTruthy();
  });
});
