import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { resetStoreForTests, useStore } from './store';

beforeEach(async () => {
  await resetStoreForTests();
});
afterEach(cleanup);

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('App', () => {
  it('renders the welcome screen with the privacy line', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'WatIf' })).toBeTruthy();
    expect(screen.getByText('Your grades stay on this device.')).toBeTruthy();
  });

  it('golden G1 end to end in the UI: grade entry, solver, ladder', async () => {
    await useStore.getState().hydrate();
    const term = await useStore.getState().createTerm({ season: 'Winter', year: 2027 });
    const { buildCourse } = await import('./lib/courseDraft');
    const course = await useStore.getState().addCourse(
      buildCourse(
        term.id,
        {
          code: 'SYDE 292',
          units: 0.5,
          components: [
            { name: 'A1', weight: 20, kind: 'assignment', isBonus: false, itemCount: 1 },
            { name: 'Midterm', weight: 30, kind: 'midterm', isBonus: false, itemCount: 1 },
            { name: 'Final', weight: 50, kind: 'final', isBonus: false, itemCount: 1 },
          ],
        },
        (() => {
          let n = 0;
          return () => `x${++n}`;
        })(),
      ),
    );
    await resetStoreForTests({ keepDb: true });

    renderAt(`/t/${term.id}/c/${course.id}`);
    const a1 = await screen.findByLabelText('Score for A1');
    fireEvent.change(a1, { target: { value: '80' } });
    fireEvent.blur(a1);
    const mid = screen.getByLabelText('Score for Midterm');
    fireEvent.change(mid, { target: { value: '70/100' } });
    fireEvent.blur(mid);

    const header = screen.getByRole('banner');
    expect((await within(header).findAllByText('74.0%')).length).toBe(2); // current and projected
    expect(within(header).getByText('37.0%')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Target (%)'), { target: { value: '75' } });
    fireEvent.click(screen.getByLabelText('Final only'));
    expect((await screen.findByRole('status')).textContent).toBe('Need 76.0% on the Final.');
    void course;
  });
});
