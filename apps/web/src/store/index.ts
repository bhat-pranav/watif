import {
  CourseSchema,
  SettingsSchema,
  TermSchema,
  defaultSettings,
  parseBackup,
  serializeBackup,
  type Course,
  type ID,
  type Item,
  type Settings,
  type Term,
} from '@watif/schema';
import { create } from 'zustand';
import { db } from '../db/db';
import { clearLastBackup } from '../lib/backup';
import { newId } from '../lib/ids';
import { parseScore } from '../lib/score';
import { useImportQueue } from './importQueue';

type Season = Term['season'];

interface State {
  ready: boolean;
  terms: Term[];
  courses: Record<ID, Course>;
  settings: Settings;
}

interface Actions {
  hydrate: () => Promise<void>;
  createTerm: (input: { season: Season; year: number }) => Promise<Term>;
  addCourse: (course: Course) => Promise<Course>;
  deleteCourse: (courseId: ID) => Promise<void>;
  lockCourse: (termId: ID, courseId: ID, grade: number | null) => Promise<void>;
  setTermTarget: (termId: ID, target: number | null) => Promise<void>;
  setItemScore: (courseId: ID, itemId: ID, raw: string | null) => Promise<void>;
  setItemExcused: (courseId: ID, itemId: ID, excused: boolean) => Promise<void>;
  setAssumedOverride: (courseId: ID, itemId: ID, value: number | null) => Promise<void>;
  setCourseTarget: (courseId: ID, target: number | null) => Promise<void>;
  updateSettings: (next: Settings) => Promise<void>;
  /** Backup text for everything on this device. Throws if the data fails validation. */
  exportBackup: () => Promise<string>;
  /** Replace all data with a backup. Validates first; throws before touching the database. */
  restoreBackup: (text: string) => Promise<void>;
  /** Wipe IndexedDB, caches and service workers; the app returns to first run. */
  deleteAllData: () => Promise<void>;
}

const initial: State = { ready: false, terms: [], courses: {}, settings: defaultSettings };

let hydrating: Promise<void> | null = null;

const now = () => new Date().toISOString();

function omit<T extends object, K extends keyof T>(o: T, key: K): Omit<T, K> {
  const copy = { ...o };
  delete copy[key];
  return copy;
}

/** Writes run one at a time so each reads the state the previous one produced. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export const useStore = create<State & Actions>()((set, get) => {
  /** Validate, persist, then publish a changed course. Nothing changes if validation fails. */
  async function saveCourse(next: Course): Promise<Course> {
    const valid = CourseSchema.parse(next);
    await db.courses.put(valid);
    set((s) => ({ courses: { ...s.courses, [valid.id]: valid } }));
    return valid;
  }

  async function saveTerm(next: Term): Promise<Term> {
    const valid = TermSchema.parse({ ...next, updatedAt: now() });
    await db.terms.put(valid);
    set((s) => ({ terms: s.terms.map((t) => (t.id === valid.id ? valid : t)) }));
    return valid;
  }

  function requireCourse(id: ID): Course {
    const c = get().courses[id];
    if (!c) throw new Error(`Unknown course ${id}`);
    return c;
  }

  function requireTerm(id: ID): Term {
    const t = get().terms.find((x) => x.id === id);
    if (!t) throw new Error(`Unknown term ${id}`);
    return t;
  }

  function mapItem(course: Course, itemId: ID, fn: (item: Item) => Item): Course {
    let found = false;
    const components = course.components.map((k) => ({
      ...k,
      items: k.items.map((it) => {
        if (it.id !== itemId) return it;
        found = true;
        return fn(it);
      }),
    }));
    if (!found) throw new Error(`Unknown item ${itemId}`);
    return { ...course, components };
  }

  return {
    ...initial,

    hydrate() {
      hydrating ??= (async () => {
        const [terms, courses, row] = await Promise.all([
          db.terms.toArray(),
          db.courses.toArray(),
          db.settings.get('app'),
        ]);
        let settings = defaultSettings;
        if (row) {
          const parsed = SettingsSchema.safeParse(row.value);
          if (parsed.success) settings = parsed.data;
        } else {
          await db.settings.put({ key: 'app', value: defaultSettings });
        }
        terms.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        set({
          ready: true,
          terms,
          courses: Object.fromEntries(courses.map((c) => [c.id, c])),
          settings,
        });
      })();
      return hydrating;
    },

    createTerm({ season, year }) {
      return serial(async () => {
        const stamp = now();
        const term = TermSchema.parse({
          id: newId(),
          schemaVersion: 1,
          name: `${season} ${year}`,
          season,
          year,
          status: 'active',
          courseOrder: [],
          benchmarks: [],
          lockedCourses: {},
          createdAt: stamp,
          updatedAt: stamp,
        } satisfies Term);
        await db.terms.put(term);
        set((s) => ({ terms: [...s.terms, term] }));
        return term;
      });
    },

    addCourse(course) {
      return serial(async () => {
        const valid = CourseSchema.parse(course);
        const term = get().terms.find((t) => t.id === valid.termId);
        if (!term) throw new Error(`Unknown term ${valid.termId}`);
        const nextTerm = TermSchema.parse({
          ...term,
          courseOrder: [...term.courseOrder, valid.id],
          updatedAt: now(),
        });
        await db.transaction('rw', db.terms, db.courses, async () => {
          await db.courses.put(valid);
          await db.terms.put(nextTerm);
        });
        set((s) => ({
          courses: { ...s.courses, [valid.id]: valid },
          terms: s.terms.map((t) => (t.id === nextTerm.id ? nextTerm : t)),
        }));
        return valid;
      });
    },

    deleteCourse(courseId) {
      return serial(async () => {
        const course = requireCourse(courseId);
        const term = get().terms.find((t) => t.id === course.termId);
        const nextTerm = term
          ? TermSchema.parse({
              ...term,
              courseOrder: term.courseOrder.filter((id) => id !== courseId),
              lockedCourses: omit(term.lockedCourses, courseId),
              updatedAt: now(),
            })
          : null;
        await db.transaction('rw', db.terms, db.courses, async () => {
          await db.courses.delete(courseId);
          if (nextTerm) await db.terms.put(nextTerm);
        });
        set((s) => ({
          courses: omit(s.courses, courseId),
          terms: nextTerm ? s.terms.map((t) => (t.id === nextTerm.id ? nextTerm : t)) : s.terms,
        }));
      });
    },

    lockCourse(termId, courseId, grade) {
      return serial(async () => {
        const term = requireTerm(termId);
        const rest = omit(term.lockedCourses, courseId);
        await saveTerm({
          ...term,
          lockedCourses: grade === null ? rest : { ...rest, [courseId]: grade },
        });
      });
    },

    setTermTarget(termId, target) {
      return serial(async () => {
        const term = requireTerm(termId);
        await saveTerm(target === null ? omit(term, 'target') : { ...term, target });
      });
    },

    setItemScore(courseId, itemId, raw) {
      return serial(async () => {
        const course = requireCourse(courseId);
        if (raw === null) {
          await saveCourse(
            mapItem(course, itemId, (it) => ({ ...omit(it, 'score'), status: 'pending' })),
          );
          return;
        }
        const parsed = parseScore(raw);
        if (!parsed.ok) throw new Error(parsed.error);
        await saveCourse(
          mapItem(course, itemId, (it) => ({
            ...it,
            status: 'graded',
            score: { earned: parsed.earned, possible: parsed.possible },
          })),
        );
      });
    },

    setItemExcused(courseId, itemId, excused) {
      return serial(async () => {
        const course = requireCourse(courseId);
        await saveCourse(
          mapItem(course, itemId, (it) => ({
            ...omit(it, 'score'),
            status: excused ? 'excused' : 'pending',
          })),
        );
      });
    },

    setAssumedOverride(courseId, itemId, value) {
      return serial(async () => {
        const course = requireCourse(courseId);
        await saveCourse(
          mapItem(course, itemId, (it) =>
            value === null ? omit(it, 'assumedOverride') : { ...it, assumedOverride: value },
          ),
        );
      });
    },

    setCourseTarget(courseId, target) {
      return serial(async () => {
        const course = requireCourse(courseId);
        await saveCourse(target === null ? omit(course, 'target') : { ...course, target });
      });
    },

    updateSettings(next) {
      return serial(async () => {
        const valid = SettingsSchema.parse(next);
        await db.settings.put({ key: 'app', value: valid });
        set({ settings: valid });
      });
    },

    exportBackup() {
      return serial(async () => {
        const { terms, courses, settings } = get();
        return serializeBackup({ terms, courses: Object.values(courses), settings }, now());
      });
    },

    restoreBackup(text) {
      return serial(async () => {
        const { data } = parseBackup(text);
        await db.transaction('rw', db.terms, db.courses, db.settings, async () => {
          await Promise.all([db.terms.clear(), db.courses.clear(), db.settings.clear()]);
          await db.terms.bulkPut(data.terms);
          await db.courses.bulkPut(data.courses);
          await db.settings.put({ key: 'app', value: data.settings });
        });
        useImportQueue.getState().clear();
        set({
          terms: [...data.terms].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
          courses: Object.fromEntries(data.courses.map((c) => [c.id, c])),
          settings: data.settings,
        });
      });
    },

    deleteAllData() {
      return serial(async () => {
        // Clear the tables rather than db.delete(): that would close the Dexie instance.
        await db.transaction('rw', db.terms, db.courses, db.settings, async () => {
          await Promise.all([db.terms.clear(), db.courses.clear(), db.settings.clear()]);
          await db.settings.put({ key: 'app', value: defaultSettings });
        });
        useImportQueue.getState().clear();
        clearLastBackup();
        await wipeBrowserCaches();
        set({ ready: true, terms: [], courses: {}, settings: defaultSettings });
      });
    },
  };
});

/** Service workers and Cache Storage, when the browser has them (absent under jsdom). */
async function wipeBrowserCaches(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (typeof caches !== 'undefined') {
      await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
    }
  } catch {
    // Best effort: the user's data is already gone from IndexedDB.
  }
}

/** Test helper: forget hydration and wipe state (and, unless told otherwise, the database). */
export async function resetStoreForTests(opts: { keepDb?: boolean } = {}): Promise<void> {
  await queue;
  hydrating = null;
  useStore.setState({ ...initial });
  if (!opts.keepDb) {
    await Promise.all([db.terms.clear(), db.courses.clear(), db.settings.clear()]);
  }
}
