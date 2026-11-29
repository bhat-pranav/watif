import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { buildCourse, type CourseDraft } from '../lib/courseDraft';
import { makeShareLink } from '../lib/shareLink';
import { resetStoreForTests, useStore } from '../store';
import { useImportQueue } from '../store/importQueue';

let n = 0;
const id = () => `c${++n}`;

const single = (code: string, comps: CourseDraft['components']): CourseDraft => ({
  code,
  units: 0.5,
  components: comps,
});

let termId = '';

/** Golden G7: A is complete at 80; B has Midterm 40% = 60 and a pending Final worth 60%. */
async function seedG7() {
  const { addCourse, setItemScore } = useStore.getState();
  const a = await addCourse(
    buildCourse(
      termId,
      single('AAA 100', [
        { name: 'Final', weight: 100, kind: 'final', isBonus: false, itemCount: 1 },
      ]),
      id,
    ),
  );
  await setItemScore(a.id, a.components[0]!.items[0]!.id, '80');
  const b = await addCourse(
    buildCourse(
      termId,
      single('BBB 200', [
        { name: 'Midterm', weight: 40, kind: 'midterm', isBonus: false, itemCount: 1 },
        { name: 'Final', weight: 60, kind: 'final', isBonus: false, itemCount: 1 },
      ]),
      id,
    ),
  );
  await setItemScore(b.id, b.components[0]!.items[0]!.id, '60');
  return { a, b };
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(async () => {
  localStorage.clear();
  await resetStoreForTests();
  useImportQueue.getState().clear();
  await useStore.getState().hydrate();
  termId = (await useStore.getState().createTerm({ season: 'Winter', year: 2027 })).id;
});
afterEach(cleanup);

async function openSheet(target: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Set a term target' }));
  fireEvent.change(await screen.findByLabelText('Term target (%)'), { target: { value: target } });
}

describe('term target sheet (golden G7)', () => {
  it('uniform item score: need 76.7 on everything left', async () => {
    await seedG7();
    renderAt(`/t/${termId}`);
    await openSheet('75');
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Need 76.7% on everything left this term.',
      ),
    );
  });

  it('uniform course grade: each open course needs 70, and B needs 76.7 on its items', async () => {
    await seedG7();
    renderAt(`/t/${termId}`);
    await openSheet('75');
    fireEvent.click(screen.getByLabelText('Same grade in every course'));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('Each open course needs 70.0%.'),
    );
    const per = screen.getByLabelText('Per-course requirement');
    expect(within(per).getByText(/BBB 200: need 76\.7% on each remaining item/)).toBeTruthy();
  });

  it('flags an out-of-reach target with text, and locking a course re-solves', async () => {
    const { b } = await seedG7();
    renderAt(`/t/${termId}`);
    await openSheet('95');
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Out of reach/));
    fireEvent.click(screen.getByRole('button', { name: /^Lock BBB 200 at/ }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('Term complete: 70.0%.'),
    );
    await waitFor(() =>
      expect(useStore.getState().terms[0]?.lockedCourses).toEqual({ [b.id]: 60 }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unlock BBB 200' }));
    await waitFor(() => expect(useStore.getState().terms[0]?.lockedCourses).toEqual({}));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Out of reach/));
  });

  it('rejects a target outside 0..100', async () => {
    await seedG7();
    renderAt(`/t/${termId}`);
    await openSheet('150');
    expect(screen.getByRole('status').textContent).toBe('Enter a target between 0 and 100.');
  });

  it('shows the benchmark ladder from default benchmarks', async () => {
    await seedG7();
    renderAt(`/t/${termId}`);
    await openSheet('75');
    const table = screen.getByRole('table', { name: 'Term benchmark ladder' });
    expect(within(table).getAllByRole('row').length).toBe(1 + 6);
  });
});

describe('GPA view', () => {
  it('shows the unofficial GPA only when enabled, from per-course GPAs', async () => {
    await seedG7();
    const view = renderAt(`/t/${termId}`);
    await screen.findByText('Term average (projected)');
    expect(screen.queryByText(/unofficial/)).toBeNull();
    view.unmount();
    await useStore.getState().updateSettings({ ...useStore.getState().settings, showGpa: true });
    renderAt(`/t/${termId}`);
    // A = 80 -> 3.7; B projected 60 -> 1.7; mean = 2.70
    expect(await screen.findByText('2.70')).toBeTruthy();
    expect(screen.getByText(/unofficial/)).toBeTruthy();
  });
});

describe('share view', () => {
  async function linkFor() {
    const { b } = await seedG7();
    const link = makeShareLink(b, 'Winter 2027', 'https://watif.test');
    return new URL(link).hash;
  }

  it('previews structure and adds a fresh course to the term', async () => {
    const hash = await linkFor();
    renderAt(`/s${hash}`);
    expect(await screen.findByRole('heading', { name: 'BBB 200' })).toBeTruthy();
    const list = screen.getByLabelText('Components');
    expect(within(list).getByText('Midterm')).toBeTruthy();
    expect(within(list).getByText('60%')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Add to Winter 2027/ }));
    await waitFor(() => expect(Object.keys(useStore.getState().courses).length).toBe(3));
    const added = Object.values(useStore.getState().courses).find(
      (c) => c.source.kind === 'share',
    )!;
    expect(added.components.every((k) => k.items.every((i) => i.status === 'pending'))).toBe(true);
  });

  it('shows a clear error for a bad code and adds nothing', async () => {
    renderAt('/s#not-a-real-code');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add to/ })).toBeNull();
    expect(Object.keys(useStore.getState().courses).length).toBe(0);
  });

  it('with no term, creates one inline and adds the course', async () => {
    const hash = await linkFor();
    await useStore.getState().deleteAllData();
    renderAt(`/s${hash}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Create term and add course' }));
    await waitFor(() => expect(Object.keys(useStore.getState().courses).length).toBe(1));
    expect(useStore.getState().terms.length).toBe(1);
  });
});

describe('add course hub share card', () => {
  it('rejects text that is not a code', async () => {
    renderAt(`/t/${termId}/add`);
    fireEvent.change(await screen.findByLabelText('Share link or code'), {
      target: { value: 'hello there!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText(/does not look like a share link/)).toBeTruthy();
  });
});
