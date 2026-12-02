// Types for the copied engine.mjs (plain JavaScript): the slice src/client/lib/plan-edit.ts reads.
// Not made by sync-takeoff.mjs (it copies and prunes only .mjs files), so it stays when the copy is re-synced.
/** "12' 6\"", "150", "3.2 m" to inches; NaN when it is not a length. */
export function parseLength(text: string | number): number;
/** Inches as feet-inches to the nearest 1/16: 150.5 -> 12' 6-1/2". */
export function formatLength(inches: number): string;
