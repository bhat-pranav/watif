// Pure calculation engine: no React, no DOM, no I/O, no Date.now(), no runtime deps.
export const ENGINE_PACKAGE = '@watif/engine';

export { EPS, WEIGHT_TOLERANCE } from './constants';
export {
  clampForDisplay,
  evaluateCourse,
  projectWithFreeSet,
  weightGap,
  type ComponentBreakdown,
  type CourseEvaluation,
} from './evaluate';
export {
  ceilTo,
  courseLadder,
  ladderTargets,
  resolveFreeSet,
  solveCourse,
  solveMonotone,
  type CourseSolveOptions,
  type CourseSolveResult,
  type Decimals,
  type FreeSet,
  type LadderRow,
  type SolveOutcome,
  type SolveStatus,
} from './solve';
export {
  solveTerm,
  termAverage,
  termLadder,
  type TermCourseEntry,
  type TermCourseRole,
  type TermSolveInput,
  type TermSolveMode,
  type TermSolveResult,
  type UniformCourseTermResult,
  type UniformItemTermResult,
} from './term';
export { runPipeline, type PipelineResult, type ScoredComponent } from './pipeline';
export { prepareCourse, type PreparedComponent, type PreparedItem } from './weights';
