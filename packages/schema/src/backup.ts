import { z } from 'zod';
import { CourseSchema } from './course';
import { BackupError } from './errors';
import { CURRENT_SCHEMA_VERSION, migrateBackup } from './migrations';
import { ISODateTimeSchema } from './primitives';
import { SettingsSchema } from './settings';
import { TermSchema } from './term';

export const BackupDataSchema = z.object({
  terms: z.array(TermSchema),
  courses: z.array(CourseSchema),
  settings: SettingsSchema,
});
export type BackupData = z.infer<typeof BackupDataSchema>;

export const BackupFileSchema = z
  .object({
    format: z.literal('watif-backup'),
    schemaVersion: z.literal(1),
    exportedAt: ISODateTimeSchema,
    data: BackupDataSchema,
  })
  .superRefine((backup, ctx) => {
    const termIds = new Set<string>();
    backup.data.terms.forEach((term, i) => {
      if (termIds.has(term.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate term id ${term.id}`,
          path: ['data', 'terms', i, 'id'],
        });
      }
      termIds.add(term.id);
    });

    const courseTerm = new Map<string, string>();
    backup.data.courses.forEach((course, i) => {
      if (courseTerm.has(course.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate course id ${course.id}`,
          path: ['data', 'courses', i, 'id'],
        });
      }
      courseTerm.set(course.id, course.termId);
      if (!termIds.has(course.termId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Course ${course.id} belongs to unknown term ${course.termId}`,
          path: ['data', 'courses', i, 'termId'],
        });
      }
    });

    // Each term's courseOrder must list exactly the courses that belong to it.
    backup.data.terms.forEach((term, i) => {
      for (const courseId of term.courseOrder) {
        if (courseTerm.get(courseId) !== term.id) {
          ctx.addIssue({
            code: 'custom',
            message: `courseOrder lists ${courseId}, which is not a course of term ${term.id}`,
            path: ['data', 'terms', i, 'courseOrder'],
          });
        }
      }
      const listed = new Set(term.courseOrder);
      for (const [courseId, termId] of courseTerm) {
        if (termId === term.id && !listed.has(courseId)) {
          ctx.addIssue({
            code: 'custom',
            message: `Course ${courseId} is missing from courseOrder of term ${term.id}`,
            path: ['data', 'terms', i, 'courseOrder'],
          });
        }
      }
      for (const courseId of Object.keys(term.lockedCourses)) {
        if (courseTerm.get(courseId) !== term.id) {
          ctx.addIssue({
            code: 'custom',
            message: `lockedCourses refers to ${courseId}, which is not a course of term ${term.id}`,
            path: ['data', 'terms', i, 'lockedCourses', courseId],
          });
        }
      }
    });
  });
export type BackupFile = z.infer<typeof BackupFileSchema>;

/** Deterministic backup text: sorted collections, schema key order, 2-space indent, LF. */
export function serializeBackup(data: BackupData, exportedAt: string): string {
  const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const file = BackupFileSchema.parse({
    format: 'watif-backup',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt,
    data: {
      terms: [...data.terms].sort(
        (a, b) => byString(a.createdAt, b.createdAt) || byString(a.id, b.id),
      ),
      courses: [...data.courses].sort((a, b) => byString(a.id, b.id)),
      settings: data.settings,
    },
  });
  return `${JSON.stringify(file, null, 2)}\n`;
}

const MAX_REPORTED_ISSUES = 10;

/** Parse, migrate and validate backup text. Throws BackupError. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('invalid-json', 'This file is not valid JSON');
  }
  const migrated = migrateBackup(raw);
  const result = BackupFileSchema.safeParse(migrated);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, MAX_REPORTED_ISSUES)
      .map((issue) => `${issue.path.map(String).join('.') || 'root'}: ${issue.message}`);
    throw new BackupError('invalid-backup', 'This file is not a valid WatIf backup', issues);
  }
  return result.data;
}
