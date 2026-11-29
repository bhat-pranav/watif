import { z } from 'zod';
import { ISODateTimeSchema, IdSchema, PercentSchema } from './primitives';

export const SeasonSchema = z.enum(['Fall', 'Winter', 'Spring']);

export const TermSchema = z
  .object({
    id: IdSchema,
    schemaVersion: z.literal(1),
    name: z.string().min(1).max(60),
    season: SeasonSchema,
    year: z.number().int().min(2000).max(2100),
    status: z.enum(['active', 'archived']),
    courseOrder: z.array(IdSchema).max(100),
    target: PercentSchema.optional(),
    benchmarks: z.array(PercentSchema).max(20),
    lockedCourses: z.record(IdSchema, PercentSchema),
    createdAt: ISODateTimeSchema,
    updatedAt: ISODateTimeSchema,
  })
  .refine((term) => new Set(term.courseOrder).size === term.courseOrder.length, {
    message: 'courseOrder contains duplicate ids',
    path: ['courseOrder'],
  });
export type Term = z.infer<typeof TermSchema>;
