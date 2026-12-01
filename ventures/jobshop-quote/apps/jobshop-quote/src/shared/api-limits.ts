// Plain limits and constants shared by the request schemas (api-schema.ts) and the SPA. A leaf
// module: api-schema.ts imports these and api.ts re-exports both, so no cycle forms.

/** Most rows one rate-card import may carry (a shop's whole card is tens of rows). */
export const MAX_RATE_IMPORT_ROWS = 500;

/** At most this many routings recorded per line (append mode can stack several). */
export const MAX_LINE_ROUTINGS = 20;

/** Most operations a quote line has (costing.ts caps the estimate at 30). */
export const MAX_LINE_OPERATIONS = 30;

export const WIN_LOSS_WINDOWS = ["90", "365", "all"] as const;
export type WinLossWindow = (typeof WIN_LOSS_WINDOWS)[number];
