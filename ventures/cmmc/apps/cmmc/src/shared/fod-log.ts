// The FOD log: one row per foreign object debris check a shop makes (a walk or sweep of an area, a
// close-out look before a part or assembly is closed up, a tool count at a shadow board) and per lost
// tool or foreign object reported. It is the record behind the foreign object prevention that AS9100D
// adds inside ISO 9001 8.5.4 (Preservation): the standard is copyrighted and its text is not quoted
// here or in the app; the shop reads the requirement in its own copy. What the log keeps, the kinds of
// check and the order of the checks below are this app's, written for a machine shop.
//
// The log does not decide whether a part is damaged. It keeps what was looked at and found, says the
// first thing still to do (a tool still missing, a find that reached a part with no NCR), and shows
// when each area was last checked, so a cell nobody has walked in a month stands out. Shared by the
// Worker and the SPA; everything here is pure.

import { addDays, daysBetween, isIsoDate } from "./affirmation";

/** The ISO 9001 clause the log sits under on the ISO 9001 tab. */
export const FOD_CLAUSE_ID = "8.5.4";
/** Hard cap per organization, so one tenant cannot fill the database. */
export const MAX_FOD_PER_ORG = 5_000;
export const FOD_SHORT_MAX = 200;
export const FOD_REF_MAX = 40;
export const FOD_TEXT_MAX = 2000;
/**
 * An area whose last check is older than this many days is flagged on the card. The app's default,
 * not a figure from the standard: many shops walk daily or weekly, and the card says so.
 */
export const FOD_STALE_DAYS = 30;

export const FOD_KINDS = ["walk", "closeout", "tool_count", "lost_item", "product_find"] as const;
export type FodKind = (typeof FOD_KINDS)[number];
export const FOD_KIND_LABEL: Record<FodKind, string> = {
  walk: "FOD walk or sweep",
  closeout: "Close-out inspection",
  tool_count: "Tool count",
  lost_item: "Lost tool or item",
  product_find: "Found in a part or by a customer",
};

export const FOD_RESULTS = ["clear", "found", "missing"] as const;
export type FodResult = (typeof FOD_RESULTS)[number];
export const FOD_RESULT_LABEL: Record<FodResult, string> = {
  clear: "Clear: nothing found, every tool back",
  found: "Foreign object found",
  missing: "Tool or item missing",
};

/** The log's checks, the first that applies. */
export const FOD_CHECK = {
  missing: "Still missing: search, and hold the work it may be in",
  noNcr: "Reached a part: log an NCR",
  noAction: "Say what was done about it",
  open: "Open: close it once dealt with",
  clear: "Clear",
  closed: "Closed",
} as const;
export type FodCheck = keyof typeof FOD_CHECK;
/** The checks that need someone to act, worst first. */
export const FOD_PROBLEMS: readonly FodCheck[] = ["missing", "noNcr", "noAction"];

export interface FodFields {
  /** The shop's own number (FOD-001). */
  ref: string;
  /** The day of the check or report (YYYY-MM-DD). */
  on: string;
  kind: FodKind;
  /** The cell, machine, bench or area, as the shop names it. Areas are grouped by this text. */
  area: string;
  /** Who made the check. */
  by: string;
  result: FodResult;
  /** What was found, or what is missing (a 5/32 hex key, a safety-wire clipping, chips in a bore). */
  what: string;
  /** Part number, job or work order the object was in or near. */
  partRef: string;
  /** The object reached a part: it was found in it, or could have damaged it. */
  productAffected: boolean;
  /** What was done: removed, part cleaned and re-inspected, tool found in the tool crib. */
  action: string;
  /** The NCR raised for an affected part (the number on the NCRs tab), as written. */
  ncrRef: string;
  /** The day a missing item was found or a find was dealt with. */
  resolvedOn: string | null;
  notes: string;
}

export interface FodLike extends FodFields {
  id: string;
}

const blank = (s: string) => s.trim() === "";

/**
 * The first check that applies: a missing tool or item not yet found, a find that reached a part with
 * no NCR, a find with nothing said about what was done, a find not yet closed, then clear or closed.
 */
export function fodCheck(
  r: Pick<FodFields, "result" | "productAffected" | "ncrRef" | "action" | "resolvedOn">,
): FodCheck {
  if (r.result === "clear") return "clear";
  if (r.result === "missing" && !r.resolvedOn) return "missing";
  if (r.productAffected && blank(r.ncrRef)) return "noNcr";
  if (blank(r.action)) return "noAction";
  if (!r.resolvedOn) return "open";
  return "closed";
}

/** Problems that stop a row being saved; an empty list means it can be saved. */
export function validateFod(
  r: Pick<FodFields, "on" | "kind" | "area" | "result" | "what" | "productAffected" | "resolvedOn">,
  today: string,
): string[] {
  const errors: string[] = [];
  if (!isIsoDate(r.on)) errors.push("The date must be a date (YYYY-MM-DD).");
  else if (r.on > today) errors.push("The date cannot be in the future.");
  if (blank(r.area)) errors.push("Say which area, cell or machine.");
  if (r.result === "clear") {
    if (r.kind === "lost_item" || r.kind === "product_find")
      errors.push("A lost item or a find in a part is never clear: pick found or missing.");
    if (r.productAffected) errors.push("A clear check cannot have reached a part.");
  } else if (blank(r.what)) {
    errors.push(r.result === "missing" ? "Say what is missing." : "Say what was found.");
  }
  if (r.resolvedOn !== null) {
    if (!isIsoDate(r.resolvedOn))
      errors.push("The closing date must be a date (YYYY-MM-DD), or left blank.");
    else if (r.resolvedOn > today) errors.push("The closing date cannot be in the future.");
    else if (isIsoDate(r.on) && r.resolvedOn < r.on)
      errors.push("The closing date cannot be before the date of the check.");
  }
  return errors;
}

export interface FodArea {
  /** The area as first written; areas are matched ignoring case and spacing. */
  area: string;
  lastOn: string;
  /** Whole days from the last check to today. */
  daysSince: number;
  /** Checks of any kind in the last 365 days. */
  checks: number;
  /** Rows in the last 365 days that found something or reported something missing. */
  finds: number;
  stale: boolean;
}

export interface FodSummary {
  total: number;
  /** Finds and missing items not yet closed. */
  open: number;
  byCheck: Record<FodCheck, number>;
  /** The rows with any of the problem checks. */
  problems: number;
  /** Checks of any kind in the last 30 days. */
  last30: number;
  /** Finds and missing items in the last 365 days. */
  finds365: number;
  /** Finds that reached a part in the last 365 days. */
  affected365: number;
  /** Each area, the one checked longest ago first. */
  areas: FodArea[];
}

export const areaKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function fodSummary(rows: readonly FodFields[], today: string): FodSummary {
  const byCheck = Object.fromEntries(Object.keys(FOD_CHECK).map((k) => [k, 0])) as Record<
    FodCheck,
    number
  >;
  const since30 = addDays(today, -30);
  const since365 = addDays(today, -365);
  let open = 0;
  let last30 = 0;
  let finds365 = 0;
  let affected365 = 0;
  const areas = new Map<string, FodArea>();
  // Oldest first, so an area keeps the spelling it was first written with.
  const ordered = [...rows].sort((a, b) => a.on.localeCompare(b.on));
  for (const r of ordered) {
    const c = fodCheck(r);
    byCheck[c] += 1;
    if (r.result !== "clear" && !r.resolvedOn) open += 1;
    if (r.on >= since30) last30 += 1;
    const recent = r.on >= since365;
    const find = r.result !== "clear";
    if (recent && find) finds365 += 1;
    if (recent && find && r.productAffected) affected365 += 1;
    const key = areaKey(r.area);
    if (!key) continue;
    const a = areas.get(key) ?? {
      area: r.area.trim().replace(/\s+/g, " "),
      lastOn: r.on,
      daysSince: 0,
      checks: 0,
      finds: 0,
      stale: false,
    };
    if (r.on > a.lastOn) a.lastOn = r.on;
    if (recent) a.checks += 1;
    if (recent && find) a.finds += 1;
    areas.set(key, a);
  }
  const list = [...areas.values()].map((a) => {
    const daysSince = Math.max(0, daysBetween(a.lastOn, today));
    return { ...a, daysSince, stale: daysSince > FOD_STALE_DAYS };
  });
  list.sort((a, b) => a.lastOn.localeCompare(b.lastOn) || a.area.localeCompare(b.area));
  const problems = FOD_PROBLEMS.reduce((n, k) => n + byCheck[k], 0);
  return {
    total: rows.length,
    open,
    byCheck,
    problems,
    last30,
    finds365,
    affected365,
    areas: list,
  };
}

/** The next free FOD-nnn number, after the highest already used in that shape. */
export function nextFodRef(existing: readonly string[]): string {
  let max = 0;
  for (const ref of existing) {
    const m = /^FOD-(\d+)$/i.exec(ref.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `FOD-${String(max + 1).padStart(3, "0")}`;
}

const csvCell = (v: string) => {
  // A cell that a spreadsheet would read as a formula is prefixed with an apostrophe.
  const guarded = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

/** The log as CSV, newest first, with the check worked out. */
export function fodCsv(rows: readonly FodLike[]): string {
  const head = [
    "No.",
    "Date",
    "Kind",
    "Area",
    "By",
    "Result",
    "Found or missing",
    "Part or job",
    "Reached a part?",
    "Action",
    "NCR",
    "Closed on",
    "Check",
    "Notes",
  ];
  const body = [...rows]
    .sort((a, b) => b.on.localeCompare(a.on) || b.ref.localeCompare(a.ref))
    .map((r) => [
      r.ref,
      r.on,
      (Object.hasOwn(FOD_KIND_LABEL, r.kind) ? FOD_KIND_LABEL[r.kind] : String(r.kind)),
      r.area,
      r.by,
      (Object.hasOwn(FOD_RESULT_LABEL, r.result) ? FOD_RESULT_LABEL[r.result] : String(r.result)),
      r.what,
      r.partRef,
      r.productAffected ? "Yes" : "No",
      r.action,
      r.ncrRef,
      r.resolvedOn ?? "",
      FOD_CHECK[fodCheck(r)],
      r.notes,
    ]);
  return `${[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
