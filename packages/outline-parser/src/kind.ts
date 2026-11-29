import type { ComponentKind } from './types';

// Order matters: "Final Team Project" is a project, "Final Exam" is a final.
const RULES: [RegExp, ComponentKind][] = [
  [/\blabs?\b/i, 'lab'],
  [/project|report|presentation/i, 'project'],
  [/final/i, 'final'],
  [/midterm|\btests?\b/i, 'midterm'],
  [/quiz/i, 'quiz'],
  [/assignment|problem set|homework|\bcase\b/i, 'assignment'],
  [/participation|discussion/i, 'participation'],
];

export function kindFromName(name: string): ComponentKind {
  for (const [re, kind] of RULES) if (re.test(name)) return kind;
  return 'other';
}
