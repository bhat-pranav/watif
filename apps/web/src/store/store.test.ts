import { CourseSchema, TermSchema, defaultSettings } from '@watif/schema';
import { evaluateCourse } from '@watif/engine';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { buildCourse, type CourseDraft } from '../lib/courseDraft';
import { resetStoreForTests, useStore } from './index';

const g1: CourseDraft = {
  code: 'SYDE 292',
  units: 0.5,
  components: [
    { name: 'A1', weight: 20, kind: 'assignment', isBonus: false, itemCount: 1 },
    { name: 'Midterm', weight: 30, kind: 'midterm', isBonus: false, itemCount: 1 },
    { name: 'Final', weight: 50, kind: 'final', isBonus: false, itemCount: 1 },
  ],
};

async function setup() {
  await useStore.getState().hydrate();
  const term = await useStore.getState().createTerm({ season: 'Winter', year: 2027 });
  const course = await useStore
    .getState()
    .addCourse(buildCourse(term.id, g1, () => Math.random().toString(36).slice(2, 12)));
  return { term, course };
}

beforeEach(async () => {
  await resetStoreForTests();
});

describe('store', () => {
  it('seeds default settings on first hydrate', async () => {
    await useStore.getState().hydrate();
    expect(useStore.getState().settings).toEqual(defaultSettings);
    expect(await db.settings.get('app')).toBeTruthy();
  });

  it('hydrate is idempotent and reloads persisted data', async () => {
    const { term, course } = await setup();
    await resetStoreForTests({ keepDb: true });
    await Promise.all([useStore.getState().hydrate(), useStore.getState().hydrate()]);
    expect(useStore.getState().terms.map((t) => t.id)).toEqual([term.id]);
    expect(useStore.getState().courses[course.id]?.code).toBe('SYDE 292');
  });

  it('createTerm persists a schema-valid term named from season and year', async () => {
    await useStore.getState().hydrate();
    const term = await useStore.getState().createTerm({ season: 'Winter', year: 2027 });
    expect(term.name).toBe('Winter 2027');
    expect(TermSchema.safeParse(await db.terms.get(term.id)).success).toBe(true);
  });

  it('addCourse updates courseOrder atomically', async () => {
    const { term, course } = await setup();
    expect((await db.terms.get(term.id))?.courseOrder).toEqual([course.id]);
    expect(CourseSchema.safeParse(await db.courses.get(course.id)).success).toBe(true);
  });

  it('deleteCourse removes it from courseOrder and lockedCourses', async () => {
    const { term, course } = await setup();
    await useStore.getState().lockCourse(term.id, course.id, 80);
    await useStore.getState().deleteCourse(course.id);
    const t = await db.terms.get(term.id);
    expect(t?.courseOrder).toEqual([]);
    expect(t?.lockedCourses).toEqual({});
    expect(await db.courses.get(course.id)).toBeUndefined();
    expect(useStore.getState().courses[course.id]).toBeUndefined();
  });

  it('setItemScore grades the item and clearing returns it to pending', async () => {
    const { course } = await setup();
    const item = course.components[0]!.items[0]!;
    await useStore.getState().setItemScore(course.id, item.id, '80');
    let c = useStore.getState().courses[course.id]!;
    expect(c.components[0]!.items[0]).toMatchObject({
      status: 'graded',
      score: { earned: 80, possible: 100 },
    });
    expect(evaluateCourse(c).current).toBeCloseTo(80, 9);

    await useStore.getState().setItemScore(course.id, item.id, null);
    c = useStore.getState().courses[course.id]!;
    expect(c.components[0]!.items[0]!.status).toBe('pending');
    expect(c.components[0]!.items[0]!.score).toBeUndefined();
    expect(CourseSchema.safeParse(await db.courses.get(course.id)).success).toBe(true);
  });

  it('rejects an unparseable score without changing the course', async () => {
    const { course } = await setup();
    const item = course.components[0]!.items[0]!;
    await expect(useStore.getState().setItemScore(course.id, item.id, 'abc')).rejects.toThrow();
    expect(useStore.getState().courses[course.id]!.components[0]!.items[0]!.status).toBe('pending');
  });

  it('excuse and assumed override round-trip through the db', async () => {
    const { course } = await setup();
    const item = course.components[1]!.items[0]!;
    await useStore.getState().setItemExcused(course.id, item.id, true);
    expect((await db.courses.get(course.id))!.components[1]!.items[0]!.status).toBe('excused');
    const fin = course.components[2]!.items[0]!;
    await useStore.getState().setAssumedOverride(course.id, fin.id, 90);
    expect((await db.courses.get(course.id))!.components[2]!.items[0]!.assumedOverride).toBe(90);
    await useStore.getState().setAssumedOverride(course.id, fin.id, null);
    expect(
      (await db.courses.get(course.id))!.components[2]!.items[0]!.assumedOverride,
    ).toBeUndefined();
  });

  it('golden G1 through the store: current 74, secured 37', async () => {
    const { course } = await setup();
    const [a1, mid] = [course.components[0]!.items[0]!, course.components[1]!.items[0]!];
    await useStore.getState().setItemScore(course.id, a1.id, '80/100');
    await useStore.getState().setItemScore(course.id, mid.id, '70');
    const ev = evaluateCourse(useStore.getState().courses[course.id]!);
    expect(ev.current).toBeCloseTo(74, 9);
    expect(ev.secured).toBeCloseTo(37, 9);
  });
});
