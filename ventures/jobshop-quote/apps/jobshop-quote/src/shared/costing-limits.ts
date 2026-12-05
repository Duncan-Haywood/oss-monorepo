// The engine's limits on one quote line, shared by costing.ts and its schemas (costing-schema.ts).
// A leaf module: costing-schema.ts imports these, costing.ts imports that, and no cycle forms.

export const MAX_QUANTITY_BREAKS = 8;
export const MAX_QUANTITY = 1_000_000;
/** Fallout above 50% means starting more than twice the order: a process to fix, not to quote. */
export const MAX_FALLOUT_BPS = 5_000;

/** The most parts one stock piece can yield on a line (the schema's cap; nest.ts stays under it). */
export const MAX_PARTS_PER_STOCK = 100_000;
