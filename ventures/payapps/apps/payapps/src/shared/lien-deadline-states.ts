// The places whose lien-filing clock PayApps carries (the rules themselves are in lien-deadline.ts).
// Kept apart so the state pickers (us-states.ts, on the pay-app, org and new-job pages) can tell a
// counted state from the rest without pulling every state's lien, bond and retainage rules into the
// page's first download (about 28 kB gz; docs/history/payapps-us-states-lien-split-perf-2026-12-06.md).
// lien-deadline.ts re-exports all three names, so callers may import them from either file.

export const LIEN_DEADLINE_STATES = [
  "AK",
  "AL",
  "AZ",
  "CA",
  "CO",
  "DC",
  "DE",
  "FL",
  "GA",
  "ID",
  "KS",
  "KY",
  "MD",
  "ME",
  "MI",
  "MN",
  "MT",
  "NC",
  "ND",
  "NE",
  "NV",
  "NY",
  "OH",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TX",
  "UT",
  "VA",
  "WA",
  "WY",
] as const;
export type LienDeadlineState = (typeof LIEN_DEADLINE_STATES)[number];

export const isLienDeadlineState = (s: string | null | undefined): s is LienDeadlineState =>
  !!s && (LIEN_DEADLINE_STATES as readonly string[]).includes(s);
