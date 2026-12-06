// The first article inspection (FAI) log: one row per first article the shop ran, by part number and
// drawing revision, with why it was run (a new part, a design change, a process, tooling or location
// change, a lapse in production, a rerun), full or partial, the result, the NCR for a rejected one and
// the customer's approval. It is the record behind the AS9100D 8.5.1.3 row of the ISO 9001 tab
// (production process verification; heading only, the standard is copyrighted) and answers the
// auditor's question "which revisions of which parts have a current first article, and why was each
// one done?".
//
// What this is and is not:
// - AS9102 (SAE) is copyrighted and not reproduced. The log keeps the fields a shop already writes on
//   an AS9102 Form 1 header (part number, revision, serial, full or partial, the reason) plus what a
//   quality manager tracks across reports; the reports themselves stay where the shop makes them (the
//   free FAI checker on the machine-shop guides site, Job Shop Quote, or its own forms).
// - The reasons are the triggers the free guide page lists (machine-shop-guides/first-article-
//   inspection.html): a new part, and a change that could affect it (design, process or source,
//   inspection method, tooling, location), plus a lapse in production, a rerun and a customer request.
//   When a first article is due is set by the customer's PO clauses and quality manual, not here: the
//   app never says one is required, it says what the log shows.
// - The checks and their wording are ours. Shared by the Worker and the SPA; everything here is pure.

import { isIsoDate } from "./affirmation";

export const FAI_CLAUSE_ID = "as9100d-8.5.1.3";
/** Hard cap per organization, so one tenant cannot fill the database. */
export const MAX_FAI_PER_ORG = 5_000;
export const FAI_SHORT_MAX = 200;
export const FAI_REF_MAX = 40;
export const FAI_TEXT_MAX = 2000;
/** Characteristics on one report: a large structural part runs to a few thousand balloons. */
export const FAI_MAX_CHARACTERISTICS = 100_000;

export const FAI_KINDS = ["full", "partial"] as const;
export type FaiKind = (typeof FAI_KINDS)[number];
export const FAI_KIND_LABEL: Record<FaiKind, string> = {
  full: "Full",
  partial: "Partial (delta)",
};

export const FAI_REASONS = [
  "new_part",
  "design",
  "process",
  "method",
  "tooling",
  "location",
  "lapse",
  "rerun",
  "customer",
  "other",
] as const;
export type FaiReason = (typeof FAI_REASONS)[number];
export const FAI_REASON_LABEL: Record<FaiReason, string> = {
  new_part: "New part",
  design: "Design change (new revision)",
  process: "Process or source change",
  method: "Inspection method change",
  tooling: "Tooling change",
  location: "New location or machine",
  lapse: "Lapse in production",
  rerun: "Rerun after a rejected FAI",
  customer: "Customer request",
  other: "Other",
};

export const FAI_RESULTS = ["open", "accepted", "rejected"] as const;
export type FaiResult = (typeof FAI_RESULTS)[number];
export const FAI_RESULT_LABEL: Record<FaiResult, string> = {
  open: "Open",
  accepted: "Accepted",
  rejected: "Rejected",
};

export const FAI_APPROVALS = ["not_required", "pending", "approved", "rejected"] as const;
export type FaiApproval = (typeof FAI_APPROVALS)[number];
export const FAI_APPROVAL_LABEL: Record<FaiApproval, string> = {
  not_required: "Not required",
  pending: "Sent, waiting",
  approved: "Approved",
  rejected: "Rejected by the customer",
};

/** The log's checks, the first that applies. */
export const FAI_CHECK = {
  superseded: "Superseded by a later FAI of this revision",
  noNcr: "Rejected with no NCR number",
  rerunDue: "Rejected: a rerun is due before production",
  customerRejected: "Customer rejected the report",
  noBasis: "Partial FAI with no earlier full FAI named",
  open: "Open: results still to record",
  awaiting: "Accepted here, waiting on customer approval",
  current: "Current for this revision",
} as const;
export type FaiCheck = keyof typeof FAI_CHECK;
/** The checks that need someone to act, worst first. */
export const FAI_PROBLEMS: readonly FaiCheck[] = [
  "noNcr",
  "rerunDue",
  "customerRejected",
  "noBasis",
];

export interface FaiFields {
  /** The shop's own report number (FAI-001). */
  ref: string;
  partNumber: string;
  partName: string;
  /** The drawing revision as printed ("C", "NC", "-", "04"). */
  revision: string;
  /** Serial or lot of the part inspected. */
  serial: string;
  customer: string;
  /** PO, job or traveler number. */
  jobRef: string;
  kind: FaiKind;
  reason: FaiReason;
  /** For a partial FAI: the earlier full FAI it updates (its report number, here or on paper). */
  basedOn: string;
  /** The day the first article was started (YYYY-MM-DD). */
  startedOn: string;
  /** The day the result was recorded; null while open. */
  completedOn: string | null;
  /** Characteristics on Form 3; null when not counted. */
  characteristics: number | null;
  /** Characteristics out of tolerance or missing. */
  rejectedCount: number;
  result: FaiResult;
  /** The NCR raised for a rejected first article. */
  ncrRef: string;
  approval: FaiApproval;
  approvedOn: string | null;
  inspector: string;
  notes: string;
}

export interface FaiLike extends FaiFields {
  id: string;
}

const blank = (s: string) => s.trim() === "";

/** Part number and revision as the log groups them: trimmed, case and inner spaces ignored. */
export const partKey = (partNumber: string, revision: string) =>
  `${partNumber.trim().toUpperCase().replace(/\s+/g, " ")}\u0000${revision.trim().toUpperCase().replace(/\s+/g, " ")}`;

/** Later first: by start date, then by report number, so the newest FAI of a revision is first. */
const newestFirst = (
  a: Pick<FaiFields, "startedOn" | "ref">,
  b: Pick<FaiFields, "startedOn" | "ref">,
) =>
  b.startedOn.localeCompare(a.startedOn) ||
  b.ref.localeCompare(a.ref, undefined, { numeric: true });

/** Each row's check, keyed by its index in `rows`. A row is superseded by any later FAI of its revision. */
export function faiChecks(rows: readonly FaiFields[]): FaiCheck[] {
  const latest = new Map<string, FaiFields>();
  for (const r of rows) {
    const k = partKey(r.partNumber, r.revision);
    const cur = latest.get(k);
    if (!cur || newestFirst(r, cur) < 0) latest.set(k, r);
  }
  return rows.map((r) => faiCheck(r, latest.get(partKey(r.partNumber, r.revision)) !== r));
}

/**
 * The first check that applies: superseded by a later FAI of the same part and revision (a rejected
 * one that was rerun is answered by the rerun), rejected with no NCR, rejected and not yet rerun, the
 * customer rejected the report, a partial that names no full FAI, still open, waiting on the customer,
 * current.
 */
export function faiCheck(
  r: Pick<FaiFields, "result" | "ncrRef" | "kind" | "basedOn" | "approval">,
  superseded: boolean,
): FaiCheck {
  if (superseded) return "superseded";
  if (r.result === "rejected") return blank(r.ncrRef) ? "noNcr" : "rerunDue";
  if (r.approval === "rejected") return "customerRejected";
  if (r.kind === "partial" && blank(r.basedOn)) return "noBasis";
  if (r.result === "open") return "open";
  if (r.approval === "pending") return "awaiting";
  return "current";
}

/** Problems that stop a row being saved; an empty list means it can be saved. */
export function validateFai(
  r: Pick<
    FaiFields,
    | "partNumber"
    | "revision"
    | "kind"
    | "reason"
    | "startedOn"
    | "completedOn"
    | "characteristics"
    | "rejectedCount"
    | "result"
    | "approval"
    | "approvedOn"
  >,
  today: string,
): string[] {
  const errors: string[] = [];
  if (blank(r.partNumber)) errors.push("Say which part: its part number.");
  if (blank(r.revision))
    errors.push(
      'Say which drawing revision (as printed: "C", "NC", "-"); a first article is per revision.',
    );
  if (!isIsoDate(r.startedOn)) errors.push("The start date must be a date (YYYY-MM-DD).");
  else if (r.startedOn > today) errors.push("The start date cannot be in the future.");
  const dates: [string | null, string][] = [
    [r.completedOn, "completion"],
    [r.approvedOn, "customer answer"],
  ];
  for (const [on, name] of dates) {
    if (on === null) continue;
    if (!isIsoDate(on)) errors.push(`The ${name} date must be a date (YYYY-MM-DD), or left blank.`);
    else if (on > today) errors.push(`The ${name} date cannot be in the future.`);
    else if (isIsoDate(r.startedOn) && on < r.startedOn)
      errors.push(`The ${name} date cannot be before the start date.`);
  }
  if (r.result === "open" && r.completedOn !== null)
    errors.push("Pick the result (accepted or rejected) before giving a completion date.");
  if (r.result !== "open" && r.completedOn === null)
    errors.push("Give the date the result was recorded.");
  const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= FAI_MAX_CHARACTERISTICS;
  if (r.characteristics !== null && (!whole(r.characteristics) || r.characteristics < 1))
    errors.push("Characteristics must be a whole number of at least 1, or left blank.");
  if (!whole(r.rejectedCount)) errors.push("Rejected characteristics must be a whole number.");
  else if (r.characteristics !== null && r.rejectedCount > r.characteristics)
    errors.push("More characteristics rejected than on the report.");
  if (r.result === "accepted" && r.rejectedCount > 0)
    errors.push(
      "A first article with rejected characteristics is not accepted: record it as rejected, and the rerun as a new FAI.",
    );
  if (r.kind === "partial" && r.reason === "new_part")
    errors.push("A new part has no earlier first article to update: record a full FAI.");
  if (r.approval === "approved" || r.approval === "rejected") {
    if (r.result === "open") errors.push("Record the result before the customer's answer.");
    if (r.approvedOn === null) errors.push("Give the date of the customer's answer.");
  } else if (r.approvedOn !== null) {
    errors.push("A customer answer date needs the customer's answer (approved or rejected).");
  }
  if (r.approval === "approved" && r.result === "rejected")
    errors.push(
      "A first article rejected here cannot be approved by the customer: record the rerun.",
    );
  return errors;
}

export interface FaiPart {
  partNumber: string;
  revision: string;
  partName: string;
  /** The newest FAI of this part and revision. */
  latestRef: string;
  latestOn: string;
  check: FaiCheck;
  /** FAIs logged for this part and revision. */
  count: number;
}

/** One line per part number and revision, newest FAI's check; problems first, then by part number. */
export function faiParts(rows: readonly FaiFields[]): FaiPart[] {
  const checks = faiChecks(rows);
  const by = new Map<string, FaiPart>();
  rows.forEach((r, i) => {
    const k = partKey(r.partNumber, r.revision);
    const cur = by.get(k);
    const check = checks[i] as FaiCheck;
    if (check !== "superseded")
      by.set(k, {
        partNumber: r.partNumber.trim(),
        revision: r.revision.trim(),
        partName: r.partName.trim(),
        latestRef: r.ref,
        latestOn: r.startedOn,
        check,
        count: (cur?.count ?? 0) + 1,
      });
    else if (cur) cur.count += 1;
    else
      by.set(k, {
        partNumber: r.partNumber.trim(),
        revision: r.revision.trim(),
        partName: r.partName.trim(),
        latestRef: "",
        latestOn: "",
        check,
        count: 1,
      });
  });
  const rank = (c: FaiCheck) => {
    const p = FAI_PROBLEMS.indexOf(c);
    return p >= 0 ? p : FAI_PROBLEMS.length + Object.keys(FAI_CHECK).indexOf(c);
  };
  return [...by.values()].sort(
    (a, b) =>
      rank(a.check) - rank(b.check) ||
      a.partNumber.localeCompare(b.partNumber, undefined, { numeric: true }) ||
      a.revision.localeCompare(b.revision, undefined, { numeric: true }),
  );
}

export interface FaiSummary {
  total: number;
  /** Part number and revision pairs in the log. */
  parts: number;
  /** Pairs whose newest FAI is current. */
  current: number;
  /** Rows per check. */
  byCheck: Record<FaiCheck, number>;
  /** The rows with any of the problem checks. */
  problems: number;
  /** Characteristics on accepted and rejected reports, and how many of them were rejected. */
  characteristics: number;
  rejectedCharacteristics: number;
  /** Closed first articles accepted on the first try: accepted ones that are not reruns, over all closed ones. */
  firstPassPercent: number | null;
}

export function faiSummary(rows: readonly FaiFields[]): FaiSummary {
  const byCheck = Object.fromEntries(Object.keys(FAI_CHECK).map((k) => [k, 0])) as Record<
    FaiCheck,
    number
  >;
  const checks = faiChecks(rows);
  for (const c of checks) byCheck[c] += 1;
  let characteristics = 0;
  let rejectedCharacteristics = 0;
  let closed = 0;
  let firstPass = 0;
  for (const r of rows) {
    if (r.result === "open") continue;
    closed += 1;
    if (r.result === "accepted" && r.reason !== "rerun") firstPass += 1;
    if (r.characteristics !== null) {
      characteristics += r.characteristics;
      rejectedCharacteristics += r.rejectedCount;
    }
  }
  const parts = faiParts(rows);
  return {
    total: rows.length,
    parts: parts.length,
    current: parts.filter((p) => p.check === "current").length,
    byCheck,
    problems: FAI_PROBLEMS.reduce((n, k) => n + byCheck[k], 0),
    characteristics,
    rejectedCharacteristics,
    firstPassPercent: closed === 0 ? null : Math.round((firstPass / closed) * 100),
  };
}

/** The next free FAI-nnn number, after the highest already used in that shape. */
export function nextFaiRef(existing: readonly string[]): string {
  let max = 0;
  for (const ref of existing) {
    const m = /^FAI-(\d+)$/i.exec(ref.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `FAI-${String(max + 1).padStart(3, "0")}`;
}

const csvCell = (v: string) => {
  // A cell that a spreadsheet would read as a formula is prefixed with an apostrophe.
  const guarded = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

/** The log as CSV, newest first, with each row's check worked out. */
export function faiCsv(rows: readonly FaiLike[]): string {
  const head = [
    "FAI report no.",
    "Part number",
    "Part name",
    "Revision",
    "Serial / lot",
    "Customer",
    "PO / job",
    "Full or partial",
    "Reason",
    "Updates FAI",
    "Started",
    "Completed",
    "Characteristics",
    "Rejected characteristics",
    "Result",
    "NCR",
    "Customer approval",
    "Customer answer on",
    "Inspector",
    "Check",
    "Notes",
  ];
  const checks = faiChecks(rows);
  const body = rows
    .map((r, i) => ({ r, check: checks[i] as FaiCheck }))
    .sort((a, b) => newestFirst(a.r, b.r))
    .map(({ r, check }) => [
      r.ref,
      r.partNumber,
      r.partName,
      r.revision,
      r.serial,
      r.customer,
      r.jobRef,
      Object.hasOwn(FAI_KIND_LABEL, r.kind) ? FAI_KIND_LABEL[r.kind] : String(r.kind),
      Object.hasOwn(FAI_REASON_LABEL, r.reason) ? FAI_REASON_LABEL[r.reason] : String(r.reason),
      r.basedOn,
      r.startedOn,
      r.completedOn ?? "",
      r.characteristics === null ? "" : String(r.characteristics),
      String(r.rejectedCount),
      Object.hasOwn(FAI_RESULT_LABEL, r.result) ? FAI_RESULT_LABEL[r.result] : String(r.result),
      r.ncrRef,
      Object.hasOwn(FAI_APPROVAL_LABEL, r.approval)
        ? FAI_APPROVAL_LABEL[r.approval]
        : String(r.approval),
      r.approvedOn ?? "",
      r.inspector,
      FAI_CHECK[check],
      r.notes,
    ]);
  return `${[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
