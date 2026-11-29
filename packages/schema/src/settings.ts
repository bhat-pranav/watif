import { z } from 'zod';
import { AssumptionPolicySchema } from './course';
import { PercentSchema } from './primitives';

export const GpaRowSchema = z.object({ min: PercentSchema, gpa: z.number().min(0).max(5) });

export const SettingsSchema = z
  .object({
    schemaVersion: z.literal(1),
    defaultUnits: z.number().positive().max(4),
    defaultBenchmarks: z.array(PercentSchema).max(20),
    defaultAssumption: AssumptionPolicySchema,
    gpaTable: z.array(GpaRowSchema).max(40),
    showGpa: z.boolean(),
    decimals: z.union([z.literal(1), z.literal(2)]),
    theme: z.enum(['system', 'light', 'dark']),
  })
  .refine((s) => new Set(s.gpaTable.map((r) => r.min)).size === s.gpaTable.length, {
    message: 'gpaTable has duplicate thresholds',
    path: ['gpaTable'],
  });
export type Settings = z.infer<typeof SettingsSchema>;

/** Approximate and unofficial: Waterloo publishes no official 4.0 conversion. */
export const defaultSettings: Settings = {
  schemaVersion: 1,
  defaultUnits: 0.5,
  defaultBenchmarks: [60, 70, 75, 80, 85, 90],
  defaultAssumption: { mode: 'courseAverage', fallback: 75 },
  gpaTable: [
    { min: 90, gpa: 4.0 },
    { min: 85, gpa: 3.9 },
    { min: 80, gpa: 3.7 },
    { min: 77, gpa: 3.3 },
    { min: 73, gpa: 3.0 },
    { min: 70, gpa: 2.7 },
    { min: 67, gpa: 2.3 },
    { min: 63, gpa: 2.0 },
    { min: 60, gpa: 1.7 },
    { min: 57, gpa: 1.3 },
    { min: 53, gpa: 1.0 },
    { min: 50, gpa: 0.7 },
    { min: 0, gpa: 0.0 },
  ],
  showGpa: false,
  decimals: 1,
  theme: 'system',
};
