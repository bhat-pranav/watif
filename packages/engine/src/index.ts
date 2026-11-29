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
export { runPipeline, type PipelineResult, type ScoredComponent } from './pipeline';
export { prepareCourse, type PreparedComponent, type PreparedItem } from './weights';
