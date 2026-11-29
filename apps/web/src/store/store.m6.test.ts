import { defaultSettings, type Settings } from '@watif/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { buildCourse } from '../lib/courseDraft';
import { readLastBackup, writeLastBackup } from '../lib/backup';
import { resetStoreForTests, useStore } from './index';
import { useImportQueue } from './importQueue';

let n = 0;
const id = () => `m6id${++n}`;

async function seed() {
  await useStore.getState().hydrate();
  const term = await useStore.getState().createTerm({ season: 'Winter', year: 2027 });
  const course = await useStore.getState().addCourse(
    buildCourse(
      term.id,
      {
        code: 'ECE 105',
        units: 0.5,
        components: [
          { name: 'Mid', weight: 40, kind: 'midterm', isBonus: false, itemCount: 1 },
          { name: 'Final', weight: 60, kind: 'final', isBonus: false, itemCount: 1 },
        ],
      },
      id,
    ),
  );
  const mid = course.components[0]!.items[0]!;
  await useStore.getState().setItemScore(course.id, mid.id, '60/100');
  await useStore.getState().setTermTarget(term.id, 75);
  return { term, course };
}

const stripStamp = (text: string) => text.replace(/"exportedAt": "[^"]+"/, '"exportedAt": "X"');

beforeEach(async () => {
  localStorage.clear();
  useImportQueue.getState().clear();
  await resetStoreForTests();
});

describe('updateSettings', () => {
  it('persists a valid change', async () => {
    await useStore.getState().hydrate();
    const next: Settings = { ...defaultSettings, decimals: 2, showGpa: true };
    await useStore.getState().updateSettings(next);
    expect(useStore.getState().settings.decimals).toBe(2);
    expect((await db.settings.get('app'))?.value.showGpa).toBe(true);
  });

  it('rejects invalid settings and changes nothing', async () => {
    await useStore.getState().hydrate();
    const dup = {
      ...defaultSettings,
      gpaTable: [
        { min: 50, gpa: 1 },
        { min: 50, gpa: 2 },
      ],
    };
    await expect(useStore.getState().updateSettings(dup)).rejects.toThrow();
    expect(useStore.getState().settings).toEqual(defaultSettings);
    expect((await db.settings.get('app'))?.value).toEqual(defaultSettings);
  });
});

describe('backup and restore', () => {
  it('export -> restore -> export is identical apart from the timestamp', async () => {
    await seed();
    const first = await useStore.getState().exportBackup();
    await resetStoreForTests();
    await useStore.getState().hydrate();
    await useStore.getState().restoreBackup(first);
    const second = await useStore.getState().exportBackup();
    expect(stripStamp(second)).toBe(stripStamp(first));
  });

  it('restore replaces existing data and leaves state matching the database', async () => {
    const backup = await (async () => {
      await seed();
      return useStore.getState().exportBackup();
    })();
    await resetStoreForTests();
    await useStore.getState().hydrate();
    const other = await useStore.getState().createTerm({ season: 'Fall', year: 2026 });
    await useStore.getState().restoreBackup(backup);
    const { terms, courses } = useStore.getState();
    expect(terms.map((t) => t.name)).toEqual(['Winter 2027']);
    expect(terms.some((t) => t.id === other.id)).toBe(false);
    expect(Object.keys(courses)).toHaveLength(1);
    expect(await db.terms.count()).toBe(1);
    expect(await db.courses.count()).toBe(1);
  });

  it('a corrupt file is rejected before the database is touched', async () => {
    const { term } = await seed();
    await expect(useStore.getState().restoreBackup('{ not json')).rejects.toThrow();
    await expect(
      useStore.getState().restoreBackup(JSON.stringify({ format: 'watif-backup' })),
    ).rejects.toThrow();
    expect(useStore.getState().terms.map((t) => t.id)).toEqual([term.id]);
    expect(await db.terms.count()).toBe(1);
    expect(await db.courses.count()).toBe(1);
  });

  it('restore clears a pending import queue', async () => {
    await seed();
    const backup = await useStore.getState().exportBackup();
    useImportQueue.getState().start([
      // The queue contents are irrelevant to this test; only that it is emptied.
      { kind: 'paste', label: 'x', result: {} as never },
    ]);
    await useStore.getState().restoreBackup(backup);
    expect(useImportQueue.getState().queue).toEqual([]);
  });
});

describe('deleteAllData', () => {
  it('empties every store, resets settings and forgets the last backup', async () => {
    await seed();
    await useStore.getState().updateSettings({ ...defaultSettings, decimals: 2 });
    writeLastBackup(new Date().toISOString());
    await useStore.getState().deleteAllData();
    expect(await db.terms.count()).toBe(0);
    expect(await db.courses.count()).toBe(0);
    expect(useStore.getState().terms).toEqual([]);
    expect(useStore.getState().courses).toEqual({});
    expect(useStore.getState().settings).toEqual(defaultSettings);
    expect(useStore.getState().ready).toBe(true);
    expect(readLastBackup()).toBeNull();
  });

  it('the store still accepts writes afterwards', async () => {
    await seed();
    await useStore.getState().deleteAllData();
    const term = await useStore.getState().createTerm({ season: 'Spring', year: 2027 });
    expect(await db.terms.get(term.id)).toBeTruthy();
  });
});
