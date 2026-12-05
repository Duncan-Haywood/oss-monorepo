/**
 * The words that make a fringe plan a pension, shared by every state's certified payroll export.
 * "401(k)", not a bare 401: union locals are numbered, and "IBEW Local 401 Training Trust" is a
 * training fund.
 */
export const PENSION_PLAN_WORDS = /pension|retire|\b401\s*\(?k\b|annuit/;
