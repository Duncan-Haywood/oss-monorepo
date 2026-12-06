// The risk and opportunity register: one row per risk or opportunity a shop has named, scored for
// likelihood and impact, with what it decided to do, who owns the action, when it is due, whether
// it worked, and when the row was last assessed. It is the record behind two requirements a small
// defense shop answers at once: ISO 9001 6.1 (actions to address risks and opportunities, and a check
// that they worked) and, on a Level 2 workspace, NIST SP 800-171 3.11.1 (assess risk periodically,
// at a frequency the shop defines). ISO 9001 is copyrighted and its text is not quoted here or in the
// app; the shop reads the clause in its own copy. NIST's text is public and lives in
// controls/official-text.json.
//
// The 5 x 5 scale, the four bands and the twelve-month re-assessment default are this app's, not
// figures from either standard: neither sets a scale or a frequency. A shop that scores 1 to 3, or
// re-assesses quarterly, sets its own and says so in its procedure.
//
// The register does not decide what a risk is worth. It keeps what the shop wrote, works out the score
// and the band, and says the first thing still to do (an action nobody wrote, an action with no owner,
// one past due, a row not re-assessed on time, a done action nobody checked). Shared by the Worker and
// the SPA; everything here is pure.

import { addMonths, isCalendarDate } from "./calendar-date";

/** The ISO 9001 clause and the NIST SP 800-171 requirement the register answers. */
export const RISK_CLAUSE_ID = "6.1";
export const RISK_NIST_ID = "3.11.1";
/** Hard cap per organization, so one tenant cannot fill the database. */
export const MAX_RISKS_PER_ORG = 2_000;
export const RISK_SHORT_MAX = 200;
export const RISK_REF_MAX = 40;
export const RISK_TEXT_MAX = 4000;
/** The app's default re-assessment interval, in months; the shop can set 1 to 36 per row. */
export const RISK_REVIEW_MONTHS = 12;
export const RISK_REVIEW_MONTHS_MAX = 36;
/** Days before a re-assessment or an action is due that the card starts saying so. */
export const RISK_SOON_DAYS = 30;

export const RISK_KINDS = ["risk", "opportunity"] as const;
export type RiskKind = (typeof RISK_KINDS)[number];
export const RISK_KIND_LABEL: Record<RiskKind, string> = {
  risk: "Risk",
  opportunity: "Opportunity",
};

export const RISK_SCOPES = ["quality", "cyber", "both"] as const;
export type RiskScope = (typeof RISK_SCOPES)[number];
export const RISK_SCOPE_LABEL: Record<RiskScope, string> = {
  quality: "Quality (ISO 9001 6.1)",
  cyber: "Cyber (NIST SP 800-171 3.11.1)",
  both: "Both",
};

export const RISK_TREATMENTS = [
  "reduce",
  "avoid",
  "transfer",
  "accept",
  "pursue",
  "decline",
] as const;
export type RiskTreatment = (typeof RISK_TREATMENTS)[number];
export const RISK_TREATMENT_LABEL: Record<RiskTreatment, string> = {
  reduce: "Reduce it",
  avoid: "Avoid it (stop the activity)",
  transfer: "Transfer or share it (insurance, contract, supplier)",
  accept: "Accept it as it is",
  pursue: "Pursue it",
  decline: "Pass on it for now",
};
/** Which treatments fit which kind. */
export const TREATMENTS_FOR: Record<RiskKind, readonly RiskTreatment[]> = {
  risk: ["reduce", "avoid", "transfer", "accept"],
  opportunity: ["pursue", "decline"],
};
/** Treatments that mean someone has something to do. */
export const ACTION_TREATMENTS: readonly RiskTreatment[] = [
  "reduce",
  "avoid",
  "transfer",
  "pursue",
];

export const RISK_LEVELS = ["low", "medium", "high", "very_high"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];
export const RISK_LEVEL_LABEL: Record<RiskLevel, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  very_high: "Very high",
};
/** Likelihood and impact, 1 to 5, in words a shop uses. The words are this app's. */
export const LIKELIHOOD_LABEL = ["", "Rare", "Unlikely", "Possible", "Likely", "Almost certain"];
export const IMPACT_LABEL = ["", "Negligible", "Minor", "Moderate", "Major", "Severe"];

/** Likelihood times impact, 1 to 25. */
export const riskScore = (likelihood: number, impact: number) => likelihood * impact;

/** The band a score falls in: 1-4 low, 5-9 medium, 10-16 high, 20-25 very high (this app's bands). */
export function riskLevel(score: number): RiskLevel {
  if (score >= 20) return "very_high";
  if (score >= 10) return "high";
  if (score >= 5) return "medium";
  return "low";
}

/** The register's checks, the first that applies. */
export const RISK_CHECK = {
  noAction: "Say what will be done",
  noOwner: "Name who owns the action",
  overdue: "Action past due",
  reviewDue: "Re-assess it: the review date has passed",
  noEffect: "Action done: record whether it worked",
  underway: "Action under way",
  inHand: "In hand",
  accepted: "Accepted",
  closed: "Closed",
} as const;
export type RiskCheck = keyof typeof RISK_CHECK;
/** The checks that need someone to act, worst first. */
export const RISK_PROBLEMS: readonly RiskCheck[] = [
  "noAction",
  "noOwner",
  "overdue",
  "reviewDue",
  "noEffect",
];

export interface RiskFields {
  /** The shop's own number (RISK-001). */
  ref: string;
  kind: RiskKind;
  scope: RiskScope;
  /** A short name: "Single source for 17-4 bar", "Laptop with drawings lost". */
  title: string;
  /** Cause and effect in the shop's words: what could happen, why, and what it would do. */
  description: string;
  /** The process, department or system it sits in, as the shop names it. */
  area: string;
  /** Who owns the row and its action. */
  owner: string;
  /** 1 (rare) to 5 (almost certain), before the action. */
  likelihood: number;
  /** 1 (negligible) to 5 (severe), before the action. */
  impact: number;
  treatment: RiskTreatment;
  /** What will be done about it. */
  action: string;
  /** When the action is due (YYYY-MM-DD), or null. */
  dueOn: string | null;
  /** When the action was done, or null. */
  doneOn: string | null;
  /** How the shop checked the action worked, and what it found. */
  effect: string;
  /** Likelihood and impact once the action is in place; both or neither. */
  residualLikelihood: number | null;
  residualImpact: number | null;
  /** The day the row was last assessed (YYYY-MM-DD). */
  assessedOn: string;
  /** Months between assessments, 1 to 36. */
  reviewMonths: number;
  /** A corrective action this came from or led to (the reference on the Audits tab), as written. */
  caRef: string;
  /** The day the risk or opportunity stopped applying, or null. */
  closedOn: string | null;
  notes: string;
}

export interface RiskLike extends RiskFields {
  id: string;
}

const blank = (s: string) => s.trim() === "";
const score1to5 = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;

/** The day the row is next due for assessment. */
export const nextReviewOn = (r: Pick<RiskFields, "assessedOn" | "reviewMonths">) =>
  addMonths(r.assessedOn, r.reviewMonths);

/**
 * The first check that applies: closed; an action the treatment calls for that nobody wrote; an
 * action with no owner; an action past due; a row past its re-assessment date; a done action whose
 * effect nobody recorded; then under way, in hand or accepted.
 */
export function riskCheck(
  r: Pick<
    RiskFields,
    | "treatment"
    | "action"
    | "owner"
    | "dueOn"
    | "doneOn"
    | "effect"
    | "assessedOn"
    | "reviewMonths"
    | "closedOn"
  >,
  today: string,
): RiskCheck {
  if (r.closedOn) return "closed";
  const needsAction = ACTION_TREATMENTS.includes(r.treatment);
  if (needsAction && blank(r.action)) return "noAction";
  if (!blank(r.action) && blank(r.owner)) return "noOwner";
  if (!blank(r.action) && !r.doneOn && r.dueOn && r.dueOn < today) return "overdue";
  if (nextReviewOn(r) < today) return "reviewDue";
  if (r.doneOn && blank(r.effect)) return "noEffect";
  if (!blank(r.action) && !r.doneOn) return "underway";
  return r.treatment === "accept" || r.treatment === "decline" ? "accepted" : "inHand";
}

/** Problems that stop a row being saved; an empty list means it can be saved. */
export function validateRisk(
  r: Pick<
    RiskFields,
    | "kind"
    | "title"
    | "likelihood"
    | "impact"
    | "treatment"
    | "action"
    | "dueOn"
    | "doneOn"
    | "residualLikelihood"
    | "residualImpact"
    | "assessedOn"
    | "reviewMonths"
    | "closedOn"
  >,
  today: string,
): string[] {
  const errors: string[] = [];
  if (blank(r.title)) errors.push("Give it a short name.");
  if (!score1to5(r.likelihood)) errors.push("Likelihood must be a whole number from 1 to 5.");
  if (!score1to5(r.impact)) errors.push("Impact must be a whole number from 1 to 5.");
  const fits = Object.hasOwn(TREATMENTS_FOR, r.kind) ? TREATMENTS_FOR[r.kind] : [];
  if (!fits.includes(r.treatment))
    errors.push(
      r.kind === "risk"
        ? "A risk is reduced, avoided, transferred or accepted."
        : "An opportunity is pursued or passed on.",
    );
  if ((r.residualLikelihood === null) !== (r.residualImpact === null))
    errors.push("Give both the likelihood and the impact after the action, or neither.");
  else if (
    r.residualLikelihood !== null &&
    (!score1to5(r.residualLikelihood) || !score1to5(r.residualImpact))
  )
    errors.push("The scores after the action must be whole numbers from 1 to 5.");
  if (!isCalendarDate(r.assessedOn)) errors.push("The assessed date must be a date (YYYY-MM-DD).");
  else if (r.assessedOn > today) errors.push("The assessed date cannot be in the future.");
  if (
    !Number.isInteger(r.reviewMonths) ||
    r.reviewMonths < 1 ||
    r.reviewMonths > RISK_REVIEW_MONTHS_MAX
  )
    errors.push(`Re-assess every 1 to ${RISK_REVIEW_MONTHS_MAX} months.`);
  if (r.dueOn !== null && !isCalendarDate(r.dueOn))
    errors.push("The due date must be a date (YYYY-MM-DD), or left blank.");
  if (r.doneOn !== null) {
    if (!isCalendarDate(r.doneOn))
      errors.push("The done date must be a date (YYYY-MM-DD), or left blank.");
    else if (r.doneOn > today) errors.push("The done date cannot be in the future.");
    if (blank(r.action)) errors.push("Say what the action was before marking it done.");
  }
  if (r.closedOn !== null) {
    if (!isCalendarDate(r.closedOn))
      errors.push("The closing date must be a date (YYYY-MM-DD), or left blank.");
    else if (r.closedOn > today) errors.push("The closing date cannot be in the future.");
  }
  return errors;
}

export interface RiskSummary {
  total: number;
  /** Rows not closed. */
  open: number;
  openRisks: number;
  openOpportunities: number;
  /** Open risks per band, scored before the action. */
  byLevel: Record<RiskLevel, number>;
  byCheck: Record<RiskCheck, number>;
  /** The rows with any of the problem checks. */
  problems: number;
  /**
   * Open risks on the 5 x 5 grid: heat[impact - 1][likelihood - 1] is how many sit in that cell,
   * scored before the action.
   */
  heat: number[][];
  /** Open rows due for re-assessment within RISK_SOON_DAYS days (not yet past due). */
  reviewSoon: number;
  /** The earliest re-assessment date among open rows, or null. */
  nextReviewOn: string | null;
  /** The latest assessment of an open cyber row, the date a 3.11.1 assessor asks for, or null. */
  lastCyberAssessedOn: string | null;
  /** Open cyber rows (cyber or both). */
  cyberOpen: number;
}

export function riskSummary(rows: readonly RiskFields[], today: string): RiskSummary {
  const byCheck = Object.fromEntries(Object.keys(RISK_CHECK).map((k) => [k, 0])) as Record<
    RiskCheck,
    number
  >;
  const byLevel = Object.fromEntries(RISK_LEVELS.map((k) => [k, 0])) as Record<RiskLevel, number>;
  const heat = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 0));
  const soon = addDaysIso(today, RISK_SOON_DAYS);
  let open = 0;
  let openRisks = 0;
  let openOpportunities = 0;
  let reviewSoon = 0;
  let next: string | null = null;
  let lastCyber: string | null = null;
  let cyberOpen = 0;
  for (const r of rows) {
    byCheck[riskCheck(r, today)] += 1;
    if (r.closedOn) continue;
    open += 1;
    const due = nextReviewOn(r);
    if (!next || due < next) next = due;
    if (due >= today && due <= soon) reviewSoon += 1;
    if (r.scope !== "quality") {
      cyberOpen += 1;
      if (!lastCyber || r.assessedOn > lastCyber) lastCyber = r.assessedOn;
    }
    if (r.kind === "opportunity") {
      openOpportunities += 1;
      continue;
    }
    openRisks += 1;
    byLevel[riskLevel(riskScore(r.likelihood, r.impact))] += 1;
    const row = heat[r.impact - 1];
    if (row && r.likelihood >= 1 && r.likelihood <= 5)
      row[r.likelihood - 1] = (row[r.likelihood - 1] ?? 0) + 1;
  }
  return {
    total: rows.length,
    open,
    openRisks,
    openOpportunities,
    byLevel,
    byCheck,
    problems: RISK_PROBLEMS.reduce((n, k) => n + byCheck[k], 0),
    heat,
    reviewSoon,
    nextReviewOn: next,
    lastCyberAssessedOn: lastCyber,
    cyberOpen,
  };
}

function addDaysIso(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The order the register is read in: rows needing action first, then open risks by score (highest
 * first), then opportunities, then closed rows; ties by number.
 */
export function riskOrder<T extends RiskLike>(rows: readonly T[], today: string): T[] {
  const rank = (r: T) => {
    const c = riskCheck(r, today);
    if (c === "closed") return 3;
    if (RISK_PROBLEMS.includes(c)) return 0;
    return r.kind === "risk" ? 1 : 2;
  };
  return [...rows].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      riskScore(b.likelihood, b.impact) - riskScore(a.likelihood, a.impact) ||
      a.ref.localeCompare(b.ref, undefined, { numeric: true }),
  );
}

/** The next free RISK-nnn number, after the highest already used in that shape. */
export function nextRiskRef(existing: readonly string[]): string {
  let max = 0;
  for (const ref of existing) {
    const m = /^RISK-(\d+)$/i.exec(ref.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `RISK-${String(max + 1).padStart(3, "0")}`;
}

/**
 * The register's lines for a management review's "actions on risks and opportunities" input: what
 * stands open today, the actions finished in the period and whether their effect was checked, and
 * what is late. Empty when the register is empty.
 */
export function riskReviewLines(
  rows: readonly RiskFields[],
  from: string,
  to: string,
  today: string,
): string[] {
  if (!rows.length) return [];
  const s = riskSummary(rows, today);
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const highs = s.byLevel.high + s.byLevel.very_high;
  const lines = [
    `Risk and opportunity register today: ${n(s.openRisks, "open risk")}${s.openRisks ? ` (${highs} high or very high)` : ""}, ${n(s.openOpportunities, "open opportunity", "open opportunities")}.`,
  ];
  const done = rows.filter((r) => r.doneOn && r.doneOn >= from && r.doneOn <= to);
  if (done.length) {
    const checked = done.filter((r) => !blank(r.effect)).length;
    lines.push(
      `${n(done.length, "action")} on the register finished in the period, ${checked} with a recorded check that ${done.length === 1 ? "it" : "they"} worked.`,
    );
  } else {
    lines.push("No action on the register was finished in the period.");
  }
  const late = s.byCheck.overdue;
  const reassess = s.byCheck.reviewDue;
  if (late || reassess)
    lines.push(
      `Today: ${[late ? `${n(late, "action")} past due` : "", reassess ? `${n(reassess, "row")} past its re-assessment date` : ""].filter(Boolean).join(", ")}.`,
    );
  return lines;
}

/** A label from a map, or the key itself when the map has no own entry for it. */
const ownLabel = <K extends string>(m: Record<K, string>, k: K) => (Object.hasOwn(m, k) ? m[k] : k);

const csvCell = (v: string) => {
  // A cell that a spreadsheet would read as a formula is prefixed with an apostrophe.
  const guarded = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

/** The register as CSV, in reading order, with the score, band, next review and check worked out. */
export function riskCsv(rows: readonly RiskLike[], today: string): string {
  const head = [
    "No.",
    "Kind",
    "Scope",
    "Title",
    "Description",
    "Area",
    "Owner",
    "Likelihood",
    "Impact",
    "Score",
    "Band",
    "Treatment",
    "Action",
    "Due",
    "Done",
    "Effect checked",
    "Likelihood after",
    "Impact after",
    "Score after",
    "Assessed on",
    "Re-assess every (months)",
    "Next assessment",
    "Corrective action",
    "Closed on",
    "Check",
    "Notes",
  ];
  const body = riskOrder(rows, today).map((r) => {
    const score = riskScore(r.likelihood, r.impact);
    const after =
      r.residualLikelihood !== null && r.residualImpact !== null
        ? String(riskScore(r.residualLikelihood, r.residualImpact))
        : "";
    return [
      r.ref,
      Object.hasOwn(RISK_KIND_LABEL, r.kind) ? RISK_KIND_LABEL[r.kind] : r.kind,
      Object.hasOwn(RISK_SCOPE_LABEL, r.scope) ? RISK_SCOPE_LABEL[r.scope] : r.scope,
      r.title,
      r.description,
      r.area,
      r.owner,
      String(r.likelihood),
      String(r.impact),
      String(score),
      r.kind === "risk" ? RISK_LEVEL_LABEL[riskLevel(score)] : "",
      ownLabel(RISK_TREATMENT_LABEL, r.treatment),
      r.action,
      r.dueOn ?? "",
      r.doneOn ?? "",
      r.effect,
      r.residualLikelihood === null ? "" : String(r.residualLikelihood),
      r.residualImpact === null ? "" : String(r.residualImpact),
      after,
      r.assessedOn,
      String(r.reviewMonths),
      r.closedOn ? "" : nextReviewOn(r),
      r.caRef,
      r.closedOn ?? "",
      RISK_CHECK[riskCheck(r, today)],
      r.notes,
    ];
  });
  return `${[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
