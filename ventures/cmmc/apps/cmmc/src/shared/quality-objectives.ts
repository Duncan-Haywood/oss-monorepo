// ISO 9001 quality objectives (clause 6.2), kept as records: what each objective is, how it is
// measured, its target, who owns it, and a result per month. A small shop usually has three to six
// (on-time delivery, customer returns, scrap, first-pass first article, gauges calibrated on time),
// tracked on a whiteboard or a spreadsheet and copied into the management review once a year. Kept
// here, the review's "Quality objectives" input (9.3.2 c 2) fills itself from the months in its period.
//
// ISO 9001's text is copyrighted, so nothing here quotes it (docs/SOURCES.md, "Quality objectives").
// Whether a month met its target is plain arithmetic against the target the shop set; the app does
// not judge whether an objective is a good one. Shared by the Worker and the SPA; everything is pure.

import { isIsoDate } from "./affirmation";
import { type FeedReceipt, receiptsOnTimeMonth, receiptsRejectedMonth } from "./supplier-receipts";

export const QUALITY_OBJECTIVES_CLAUSE_ID = "iso9001-6.2";
export const MAX_OBJECTIVES_PER_ORG = 50;
/** Twenty years of monthly results. */
export const MAX_OBJECTIVE_RESULTS = 240;
export const OBJECTIVE_SHORT_MAX = 200;
export const OBJECTIVE_TEXT_MAX = 1000;
/** How many objectives the review lists one by one before summarising the rest. */
export const FACTS_LISTED = 8;

export const OBJECTIVE_DIRECTIONS = ["at_least", "at_most"] as const;
export type ObjectiveDirection = (typeof OBJECTIVE_DIRECTIONS)[number];

export interface MonthlyResult {
  /** YYYY-MM */
  month: string;
  value: number;
  note: string;
  /** CA-nnnn raised from a run of missed months ending here ("Raise a corrective action"). */
  correctiveActionRef?: string;
}

export interface QualityObjectiveFields {
  title: string;
  /** How the figure is worked out, e.g. "orders shipped on or before the promised date / orders shipped". */
  measure: string;
  /** What the value is in: "%", "ppm", "returns", "days". Shown beside every figure. */
  unit: string;
  direction: ObjectiveDirection;
  target: number;
  /** A person's name or role, as the minutes would write it. */
  owner: string;
  /** The first month results are expected (YYYY-MM). */
  startMonth: string;
  /** The day the objective stopped being tracked; its results stay on the record. */
  retiredOn: string | null;
}

export interface QualityObjectiveLike extends QualityObjectiveFields {
  id: string;
  results: MonthlyResult[];
}

const MONTH_RE = /^(\d{4})-(\d{2})$/;

export function isMonth(s: string): boolean {
  const m = MONTH_RE.exec(s);
  return !!m && Number(m[1]) >= 1900 && Number(m[2]) >= 1 && Number(m[2]) <= 12;
}

export const monthOf = (date: string) => date.slice(0, 7);

/** The month after `month` (YYYY-MM). */
export function nextMonth(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Every month from `from` to `to` inclusive (YYYY-MM); empty when `from` is after `to`. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  if (!isMonth(from) || !isMonth(to)) return out;
  for (let m = from; m <= to && out.length <= MAX_OBJECTIVE_RESULTS * 2; m = nextMonth(m))
    out.push(m);
  return out;
}

export function meetsTarget(
  o: Pick<QualityObjectiveFields, "direction" | "target">,
  value: number,
): boolean {
  return o.direction === "at_least" ? value >= o.target : value <= o.target;
}

/** "at least 95%" / "at most 2 returns": the target as the minutes write it. */
export function targetText(o: Pick<QualityObjectiveFields, "direction" | "target" | "unit">) {
  return `${o.direction === "at_least" ? "at least" : "at most"} ${figure(o.target, o.unit)}`;
}

/** A value with its unit: "%" sits on the number, anything else after a space. */
export function figure(value: number, unit: string): string {
  const n = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)));
  const u = unit.trim();
  if (!u) return n;
  return u === "%" ? `${n}%` : `${n} ${u}`;
}

/** Errors in an objective as saved. */
export function validateObjective(o: QualityObjectiveFields): string[] {
  const errors: string[] = [];
  if (!o.title.trim()) errors.push("Give the objective a name.");
  if (!o.measure.trim()) errors.push("Say how the objective is measured.");
  if (!OBJECTIVE_DIRECTIONS.includes(o.direction))
    errors.push("Say whether the target is a floor (at least) or a ceiling (at most).");
  if (!Number.isFinite(o.target)) errors.push("Give the target as a number.");
  if (!isMonth(o.startMonth)) errors.push("Give the first month as YYYY-MM.");
  if (o.retiredOn !== null) {
    if (!isIsoDate(o.retiredOn))
      errors.push("Give the retired date as a calendar date (YYYY-MM-DD).");
    else if (isMonth(o.startMonth) && monthOf(o.retiredOn) < o.startMonth)
      errors.push("An objective cannot be retired before its first month.");
  }
  return errors;
}

/** Errors in one month's result, given the objective it belongs to and today's date. */
export function validateResult(
  o: Pick<QualityObjectiveFields, "startMonth">,
  r: Pick<MonthlyResult, "month" | "value">,
  today: string,
): string[] {
  const errors: string[] = [];
  if (!isMonth(r.month)) errors.push("Give the month as YYYY-MM.");
  else {
    if (r.month > monthOf(today))
      errors.push("A result can only be recorded for a month that has started.");
    if (isMonth(o.startMonth) && r.month < o.startMonth)
      errors.push(
        `This objective starts in ${o.startMonth}; move its first month back to record ${r.month}.`,
      );
  }
  if (!Number.isFinite(r.value)) errors.push("Give the result as a number.");
  return errors;
}

/** Results sorted by month, one per month (the later write wins), capped. */
export function upsertResult(results: readonly MonthlyResult[], r: MonthlyResult): MonthlyResult[] {
  // A corrected figure keeps the corrective action already raised on that month.
  const ref = results.find((x) => x.month === r.month)?.correctiveActionRef;
  const out = results.filter((x) => x.month !== r.month);
  out.push({
    month: r.month,
    value: r.value,
    note: r.note.trim(),
    ...(ref ? { correctiveActionRef: ref } : {}),
  });
  return out.sort((a, b) => a.month.localeCompare(b.month));
}

/** Months running an objective must miss before the register offers a corrective action. */
export const MISSED_RUN_FOR_CA = 2;

export interface MissedRun {
  /** The latest results, oldest first, in consecutive calendar months, every one short of target. */
  months: MonthlyResult[];
  /** The corrective action already raised on one of those months, if any. */
  correctiveActionRef: string | null;
}

/**
 * The run of misses at the end of an objective's record: starting from its latest result, the
 * results in the months just before it, one calendar month apart, that all missed the target. A met
 * month or a month with no result ends the run (a gap is not counted as a miss). Empty when the
 * latest result met the target. ISO 9001 9.1.3 e asks whether the system performs; two misses
 * running is the point this register suggests treating it as a nonconformity (10.2), a default
 * rather than a rule of the standard.
 */
export function missedRun(
  o: Pick<QualityObjectiveLike, "direction" | "target" | "results">,
): MissedRun {
  const sorted = [...o.results].sort((a, b) => a.month.localeCompare(b.month));
  const months: MonthlyResult[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const r = sorted[i] as MonthlyResult;
    if (meetsTarget(o, r.value)) break;
    const after = months[0];
    if (after && nextMonth(r.month) !== after.month) break;
    months.unshift(r);
  }
  const ref = [...months].reverse().find((r) => r.correctiveActionRef)?.correctiveActionRef;
  return { months, correctiveActionRef: ref ?? null };
}

/**
 * The corrective action's opening text for a run of missed months: which objective, its target, and
 * each month's figure with its note. Containment is left for the owner: there are no parts to hold.
 */
export function correctiveActionFromObjective(
  o: Pick<QualityObjectiveFields, "title" | "measure" | "unit" | "direction" | "target">,
  months: readonly MonthlyResult[],
): { nonconformity: string } {
  const figures = months.map((r) => `${r.month} at ${figure(r.value, o.unit)}`).join(", ");
  const lines = [
    `Quality objective "${o.title.trim()}" (${targetText(o)}) missed its target ${months.length} months running: ${figures}.`,
  ];
  if (o.measure.trim()) lines.push(`Measured as: ${o.measure.trim()}`);
  for (const r of months) if (r.note.trim()) lines.push(`${r.month}: ${r.note.trim()}`);
  return { nonconformity: lines.join("\n") };
}

export interface ObjectiveStanding {
  /** Months in the window the objective was tracked in and that have ended (or have a result). */
  expected: string[];
  recorded: MonthlyResult[];
  met: number;
  /** Months expected with no result. */
  missing: string[];
  latest: (MonthlyResult & { met: boolean }) | null;
}

/**
 * How an objective stood over a window of dates: the months it was tracked in (its first month to the
 * month it was retired, inside the window), the results recorded for them, how many met the target,
 * and which ended months have no result. The current month is only counted once it has a result, so
 * a review held on the 5th is not told the month is missing.
 */
export function objectiveStanding(
  o: QualityObjectiveLike,
  from: string,
  to: string,
  today: string,
): ObjectiveStanding {
  let first = monthOf(from);
  if (o.startMonth > first) first = o.startMonth;
  let last = monthOf(to);
  if (o.retiredOn && monthOf(o.retiredOn) < last) last = monthOf(o.retiredOn);
  const window = monthsBetween(first, last);
  const byMonth = new Map(o.results.map((r) => [r.month, r]));
  const current = monthOf(today);
  const expected = window.filter((m) => m < current || byMonth.has(m));
  const recorded = expected.flatMap((m) => {
    const r = byMonth.get(m);
    return r ? [r] : [];
  });
  const missing = expected.filter((m) => !byMonth.has(m));
  const lastResult = recorded[recorded.length - 1];
  return {
    expected,
    recorded,
    met: recorded.filter((r) => meetsTarget(o, r.value)).length,
    missing,
    latest: lastResult ? { ...lastResult, met: meetsTarget(o, lastResult.value) } : null,
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listed = (items: string[], max = 4) =>
  items.length > max
    ? `${items.slice(0, max).join(", ")} and ${items.length - max} more`
    : items.join(", ");

/** Objectives tracked at some point inside the window (not retired before it, not started after it). */
export function objectivesInWindow<T extends QualityObjectiveFields>(
  objectives: readonly T[],
  from: string,
  to: string,
): T[] {
  return objectives.filter(
    (o) => o.startMonth <= monthOf(to) && (!o.retiredOn || o.retiredOn >= from),
  );
}

/**
 * The lines the management review shows under "Quality objectives" (9.3.2 c 2): how many objectives
 * were tracked in the period, then each one's target, months met out of months recorded, its latest
 * result and the months with nothing recorded. Counts only what was recorded here: a month with no
 * result is reported as missing, never as met or missed.
 */
export function objectiveFacts(
  objectives: readonly QualityObjectiveLike[],
  from: string,
  to: string,
  today: string,
): string[] {
  const tracked = objectivesInWindow(objectives, from, to).sort((a, b) =>
    a.title.localeCompare(b.title),
  );
  if (!tracked.length) return [];
  const standings = tracked.map((o) => ({ o, s: objectiveStanding(o, from, to, today) }));
  const latestMet = standings.filter((x) => x.s.latest?.met).length;
  const withResults = standings.filter((x) => x.s.latest).length;
  const out = [
    `${plural(tracked.length, "quality objective")} tracked in the period; ${withResults ? `${latestMet} of ${withResults} met the target in the latest month recorded` : "no results recorded for the period"}.`,
  ];
  for (const { o, s } of standings.slice(0, FACTS_LISTED)) {
    const main = s.recorded.length
      ? `met in ${s.met} of ${plural(s.recorded.length, "month")} recorded; latest ${s.latest?.month} at ${figure(s.latest?.value ?? 0, o.unit)}${s.latest?.met ? "" : ", short of the target"}`
      : "no results recorded in the period";
    const missing = s.missing.length
      ? `; ${plural(s.missing.length, "month")} with no result (${listed(s.missing)})`
      : "";
    const retired = o.retiredOn && o.retiredOn <= to ? `; retired ${o.retiredOn}` : "";
    out.push(`${o.title.trim()} (${targetText(o)}): ${main}${missing}${retired}.`);
  }
  if (standings.length > FACTS_LISTED)
    out.push(`${standings.length - FACTS_LISTED} more on the Reviews tab.`);
  return out;
}

const csvCell = (s: string) => {
  // A leading =, +, - or @ would run as a formula when the sheet is opened; a plain number
  // such as -2 or -12.5 is let through so it stays a number.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Every objective's results, one row per month, for a spreadsheet or the registrar. */
export function objectivesCsv(objectives: readonly QualityObjectiveLike[]): string {
  const rows = [
    ["Objective", "Measure", "Target", "Owner", "Month", "Result", "Met target", "Note"],
  ];
  for (const o of objectives)
    for (const r of o.results)
      rows.push([
        o.title,
        o.measure,
        targetText(o),
        o.owner,
        r.month,
        String(r.value),
        meetsTarget(o, r.value) ? "yes" : "no",
        r.note,
      ]);
  return `${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

// ---- objectives that fill themselves from the NCR log or the gauge list ----
// Several objectives most shops track are already in the app's own records. From the NCR log: how
// many NCRs were raised, how many pieces were found wrong, and what they cost. From the gauge list
// (ISO 9001 7.1.5): the share of calibrations that fell due in the month and were done on time, and
// how many gauges were found out of tolerance. From the receiving log (8.4): the share of supplier
// deliveries that arrived by the promised date, and the pieces rejected at receiving. An objective can take its monthly results from one of
// these instead of being typed in. Only months that have ended are filled (a running figure for the
// current month would read as "met" for an at-most target until the month's records came in), from
// the objective's first month to the month it was retired. A month with nothing in the record is a
// real figure, not a gap: the record is the record. NCRs count by the day the parts were found,
// calibrations by the day they were done or fell due, deliveries by the day they arrived.

export const OBJECTIVE_FEEDS = [
  "manual",
  "ncr_count",
  "ncr_pieces",
  "ncr_cost",
  "cal_on_time",
  "cal_out_of_tolerance",
  "sup_on_time",
  "sup_rejected",
] as const;
export type ObjectiveFeed = (typeof OBJECTIVE_FEEDS)[number];
export type DerivedFeed = Exclude<ObjectiveFeed, "manual">;
export type NcrFeed = Extract<DerivedFeed, `ncr_${string}`>;
export type GaugeFeed = Extract<DerivedFeed, `cal_${string}`>;
export type ReceiptFeed = Extract<DerivedFeed, `sup_${string}`>;

export const isNcrFeed = (f: ObjectiveFeed): f is NcrFeed => f.startsWith("ncr_");
export const isGaugeFeed = (f: ObjectiveFeed): f is GaugeFeed => f.startsWith("cal_");
export const isReceiptFeed = (f: ObjectiveFeed): f is ReceiptFeed => f.startsWith("sup_");

export const FEED_LABEL: Record<ObjectiveFeed, string> = {
  manual: "Typed in each month",
  ncr_count: "NCRs raised (from the NCR log)",
  ncr_pieces: "Pieces found nonconforming (from the NCR log)",
  ncr_cost: "Cost of nonconforming parts (from the NCR log)",
  cal_on_time: "Calibrations done on time (from the gauge list)",
  cal_out_of_tolerance: "Gauges found out of tolerance (from the gauge list)",
  sup_on_time: "Supplier deliveries on time (from the receiving log)",
  sup_rejected: "Pieces rejected at receiving (from the receiving log)",
};

/** The record a derived feed reads, as the register names it on screen. */
export function feedSource(f: ObjectiveFeed): string {
  return isGaugeFeed(f) ? "the gauge list" : isReceiptFeed(f) ? "the receiving log" : "the NCR log";
}

/** What the form fills in when a feed is picked; the shop can still change all of it. */
export const FEED_DEFAULTS: Record<
  DerivedFeed,
  { measure: string; unit: string; direction: ObjectiveDirection }
> = {
  ncr_count: {
    measure: "NCRs logged with a found date in the month",
    unit: "NCRs",
    direction: "at_most",
  },
  ncr_pieces: {
    measure: "Pieces found nonconforming in the month (the quantity on each NCR)",
    unit: "pieces",
    direction: "at_most",
  },
  ncr_cost: {
    measure: "Cost recorded on NCRs found in the month, in the shop's currency",
    unit: "",
    direction: "at_most",
  },
  cal_on_time: {
    measure:
      "Calibrations that fell due in the month and were done on or before the due date / calibrations that fell due",
    unit: "%",
    direction: "at_least",
  },
  cal_out_of_tolerance: {
    measure: "Calibrations done in the month that found the gauge out of tolerance",
    unit: "gauges",
    direction: "at_most",
  },
  sup_on_time: {
    measure:
      "Supplier deliveries received in the month on or before the promised date / deliveries received with a promised date",
    unit: "%",
    direction: "at_least",
  },
  sup_rejected: {
    measure: "Pieces rejected at receiving inspection in the month",
    unit: "pieces",
    direction: "at_most",
  },
};

export interface FeedNcr {
  ref: string;
  foundOn: string;
  quantity: number;
  costCents: number | null;
}

/** One recorded calibration, as the gauge feeds read it. */
export interface FeedCalibration {
  gaugeId: string;
  /** The id on the gauge's sticker, for the note. */
  tag: string;
  /** Whether the gauge is in use today (a gauge taken out of use has nothing falling due). */
  inUse: boolean;
  calibratedOn: string;
  /** The due date this calibration gave (recorded with it, or its interval after it); null if none. */
  dueOn: string | null;
  asFound: "in_tolerance" | "out_of_tolerance";
}

export interface FeedSources {
  ncrs?: readonly FeedNcr[];
  calibrations?: readonly FeedCalibration[];
  receipts?: readonly FeedReceipt[];
}

const refsListed = (refs: string[]) =>
  refs.length > 3 ? `${refs.slice(0, 3).join(", ")} and ${refs.length - 3} more` : refs.join(", ");

/** One ended month's figure for an NCR feed, with a note saying which NCRs it came from. */
export function feedMonth(
  feed: NcrFeed,
  ncrs: readonly FeedNcr[],
  month: string,
): { value: number; note: string } {
  const found = ncrs.filter((n) => monthOf(n.foundOn) === month);
  if (!found.length) return { value: 0, note: "From the NCR log: no NCRs found this month." };
  const refs = found.map((n) => n.ref);
  const which = `${plural(found.length, "NCR")} (${refsListed(refs)})`;
  if (feed === "ncr_count") return { value: found.length, note: `From the NCR log: ${which}.` };
  if (feed === "ncr_pieces")
    return {
      value: found.reduce((s, n) => s + n.quantity, 0),
      note: `From the NCR log: ${which}.`,
    };
  const costed = found.filter((n) => n.costCents !== null);
  const cents = costed.reduce((s, n) => s + (n.costCents as number), 0);
  const uncosted = found.length - costed.length;
  return {
    value: cents / 100,
    note: `From the NCR log: ${which}${uncosted ? `; ${uncosted} with no cost recorded, counted as nothing` : ""}.`,
  };
}

/**
 * Each calibration due date that fell in `month`, with whether it was met: the gauge's next
 * calibration was done on or before that date. A due date with no later calibration is late while
 * the gauge is still in use; if the gauge has since been taken out of use (reference only, out of
 * service, retired) and was never calibrated again, it is left out, since the list does not say
 * whether it left use before or after the date.
 */
export function calibrationsDue(
  calibrations: readonly FeedCalibration[],
  month: string,
): { tag: string; dueOn: string; onTime: boolean }[] {
  const byGauge = new Map<string, FeedCalibration[]>();
  for (const c of calibrations) {
    const list = byGauge.get(c.gaugeId);
    if (list) list.push(c);
    else byGauge.set(c.gaugeId, [c]);
  }
  const out: { tag: string; dueOn: string; onTime: boolean }[] = [];
  for (const list of byGauge.values()) {
    const sorted = [...list].sort((a, b) => a.calibratedOn.localeCompare(b.calibratedOn));
    sorted.forEach((c, i) => {
      if (!c.dueOn || monthOf(c.dueOn) !== month) return;
      const next = sorted.slice(i + 1).find((n) => n.calibratedOn > c.calibratedOn);
      if (!next && !c.inUse) return;
      out.push({ tag: c.tag, dueOn: c.dueOn, onTime: !!next && next.calibratedOn <= c.dueOn });
    });
  }
  return out.sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.tag.localeCompare(b.tag));
}

/** One ended month's figure for a gauge feed, with a note naming the gauges behind it. */
export function gaugeFeedMonth(
  feed: GaugeFeed,
  calibrations: readonly FeedCalibration[],
  month: string,
): { value: number; note: string } {
  if (feed === "cal_out_of_tolerance") {
    const out = calibrations.filter(
      (c) => monthOf(c.calibratedOn) === month && c.asFound === "out_of_tolerance",
    );
    const done = calibrations.filter((c) => monthOf(c.calibratedOn) === month).length;
    if (!out.length)
      return {
        value: 0,
        note: `From the gauge list: ${done ? `${plural(done, "calibration")}, none found out of tolerance` : "no calibrations done this month"}.`,
      };
    return {
      value: out.length,
      note: `From the gauge list: ${out.length} of ${plural(done, "calibration")} found out of tolerance (${refsListed(out.map((c) => c.tag))}).`,
    };
  }
  const due = calibrationsDue(calibrations, month);
  // Nothing falling due is nothing late: the month met any on-time target, and the note says why.
  if (!due.length)
    return { value: 100, note: "From the gauge list: no calibrations fell due this month." };
  const late = due.filter((d) => !d.onTime);
  const pct = Math.round(((due.length - late.length) / due.length) * 1000) / 10;
  return {
    value: pct,
    note: `From the gauge list: ${due.length - late.length} of ${plural(due.length, "calibration")} due done on time${late.length ? `; late: ${refsListed(late.map((d) => `${d.tag} (due ${d.dueOn})`))}` : ""}.`,
  };
}

/** One ended month's figure for any derived feed. */
export function derivedMonth(
  feed: DerivedFeed,
  sources: FeedSources,
  month: string,
): { value: number; note: string } {
  if (isGaugeFeed(feed)) return gaugeFeedMonth(feed, sources.calibrations ?? [], month);
  if (isReceiptFeed(feed))
    return feed === "sup_on_time"
      ? receiptsOnTimeMonth(sources.receipts ?? [], month)
      : receiptsRejectedMonth(sources.receipts ?? [], month);
  return feedMonth(feed, sources.ncrs ?? [], month);
}

/**
 * Every result a fed objective should hold today: one per ended month from its first month to the
 * month it was retired (the latest MAX_OBJECTIVE_RESULTS of them). A corrective action already
 * raised on a month stays linked to it.
 */
export function feedResults(
  o: Pick<QualityObjectiveFields, "startMonth" | "retiredOn"> & {
    results: readonly MonthlyResult[];
  },
  feed: DerivedFeed,
  sources: FeedSources,
  today: string,
): MonthlyResult[] {
  if (!isMonth(o.startMonth)) return [];
  const current = monthOf(today);
  let last = current;
  if (o.retiredOn && monthOf(o.retiredOn) < last) last = monthOf(o.retiredOn);
  const months = monthsBetween(o.startMonth, last).filter((m) => m < current);
  const refs = new Map(
    o.results.flatMap((r) => (r.correctiveActionRef ? [[r.month, r.correctiveActionRef]] : [])),
  );
  return months.slice(-MAX_OBJECTIVE_RESULTS).map((month) => {
    const ref = refs.get(month);
    return {
      month,
      ...derivedMonth(feed, sources, month),
      ...(ref ? { correctiveActionRef: ref } : {}),
    };
  });
}

/** Whether two result lists say the same thing (so a sync writes only when the log changed). */
export function sameResults(a: readonly MonthlyResult[], b: readonly MonthlyResult[]): boolean {
  return (
    a.length === b.length &&
    a.every((r, i) => {
      const s = b[i] as MonthlyResult;
      return (
        r.month === s.month &&
        r.value === s.value &&
        r.note === s.note &&
        (r.correctiveActionRef ?? "") === (s.correctiveActionRef ?? "")
      );
    })
  );
}
