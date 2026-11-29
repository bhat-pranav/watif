/** Float comparison tolerance (PRD: compare with epsilon = 1e-9, never round intermediates). */
export const EPS = 1e-9;

/**
 * Non-bonus weights must sum to 100 within this tolerance. Mirrors WEIGHT_TOLERANCE in
 * @watif/schema; duplicated because the engine may only import schema *types*.
 */
export const WEIGHT_TOLERANCE = 0.01;
