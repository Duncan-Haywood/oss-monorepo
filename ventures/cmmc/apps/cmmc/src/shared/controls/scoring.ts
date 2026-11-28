// Self-assessment scoring. Pure functions; no I/O.
//
// Level 2 score (for SPRS entry): NIST SP 800-171 DoD Assessment Methodology v1.2.1, section 2 and
// Annex A, as adopted by 32 CFR 170.24: start at 110 and subtract each NOT fully implemented
// requirement's point value (5, 3 or 1). A requirement counts only when every one of its assessment
// objectives is met (32 CFR 170.24(b)(2): NOT MET when "one or more applicable objectives for the
// security requirement is not satisfied"), so a requirement recorded as implemented or not applicable
// with any objective recorded "not_met" scores as not implemented and is listed in
// `objectiveConflicts`; "partially implemented" scores as not implemented except for the two
// partial-credit cases the methodology names:
//   - 3.5.3 (MFA): subtract 5 if MFA is not implemented; subtract 3 if it is implemented for remote and
//     privileged users but not for all general (non-privileged network) users.
//   - 3.13.11 (FIPS cryptography): subtract 5 if no encryption is employed; subtract 3 if encryption is
//     employed but it is not FIPS-validated.
// 3.12.4 (SSP) has no point value: without a system security plan an assessment cannot be completed,
// so no score is produced. Not applicable requirements count as met. Range: 110 down to -203.
//
// POA&M rules for Conditional Level 2 (Self) status, 32 CFR 170.21(a)(2): score >= 88 (80% of 110)
// ((a)(2)(i)); only 1-point requirements may be on the POA&M, except 3.13.11 when encryption is
// employed but not FIPS-validated (the 3-point partial case) ((a)(2)(ii)); and these may never be on a
// POA&M: 3.1.20, 3.1.22, 3.12.4, 3.10.3, 3.10.4, 3.10.5 ((a)(2)(iii)). POA&M closeout within 180 days of the conditional status date (170.21(b)).
// Level 1 allows no POA&M: every requirement must be met.
//
// Enduring exceptions and temporary deficiencies, 32 CFR 170.24(b)(1)(i)-(ii): a Level 2 requirement
// is assessed MET when an enduring exception is described, with its mitigations, in the SSP, or when a
// temporary deficiency is addressed in an operational plan of action (deficiency reviews, milestones,
// progress). A requirement recorded Implemented with one of these and its description counts as MET
// even with an objective recorded "not_met"; it is listed in `exceptions`, not `objectiveConflicts`,
// and the SSP prints the description. Without a description the objective rule above still applies.
// Neither applies to 3.12.4, the SSP itself: an enduring exception has to be described in the SSP
// (170.24(b)(1)(i); 170.4: "must be documented within a system security plan"), and 170.24(c)(2)(i)
// (B)(5) says "the absence of an up to date SSP" means "an assessment could not be completed". So an
// exception recorded on 3.12.4 is refused by the API and ignored here (EXCEPTION_REFUSED_NIST_IDS).
//
// See ./sources.ts for citations and the verification caveat.
import type { ObjectiveResult } from "../enums";
import { LEVEL1_REQUIREMENTS } from "./level1";
import { LEVEL2_BY_NIST_ID, LEVEL2_REQUIREMENTS, type Level2Requirement } from "./level2";

export const IMPLEMENTATION_STATUSES = [
  "not_assessed",
  "not_implemented",
  "partially_implemented",
  "implemented",
  "not_applicable",
] as const;
export type ImplementationStatus = (typeof IMPLEMENTATION_STATUSES)[number];

export const PARTIAL_CREDIT_KEYS = [
  "mfa_remote_and_privileged_only",
  "encryption_not_fips",
] as const;
export type PartialCreditKey = (typeof PARTIAL_CREDIT_KEYS)[number];

export interface PartialCreditRule {
  nistId: string;
  key: PartialCreditKey;
  deduction: number;
  label: string;
}

/** The only reduced deductions DoD Assessment Methodology v1.2.1 allows. */
export const PARTIAL_CREDIT_RULES: readonly PartialCreditRule[] = [
  {
    nistId: "3.5.3",
    key: "mfa_remote_and_privileged_only",
    deduction: 3,
    label: "MFA implemented for remote and privileged users, but not for all general users",
  },
  {
    nistId: "3.13.11",
    key: "encryption_not_fips",
    deduction: 3,
    label: "Encryption employed to protect CUI, but it is not FIPS-validated",
  },
];

export const MAX_SCORE = 110;
export const CONDITIONAL_MIN_SCORE = 88;
export const POAM_CLOSEOUT_DAYS = 180;
/** 32 CFR 170.21(a)(2)(iii): never allowed on a POA&M. */
export const POAM_EXCLUDED_NIST_IDS = [
  "3.1.20",
  "3.1.22",
  "3.12.4",
  "3.10.3",
  "3.10.4",
  "3.10.5",
] as const;
export const SSP_NIST_ID = "3.12.4";

/** 32 CFR 170.24(b)(1)(i) and (ii); definitions in 32 CFR 170.4. */
export const MET_EXCEPTION_KINDS = ["enduring_exception", "temporary_deficiency"] as const;
export type MetExceptionKind = (typeof MET_EXCEPTION_KINDS)[number];

/**
 * Requirements on which neither an enduring exception nor a temporary deficiency can count: 3.12.4,
 * the system security plan the exception would be described in (32 CFR 170.24(b)(1)(i), (c)(2)(i)(B)(5)).
 */
export const EXCEPTION_REFUSED_NIST_IDS: readonly string[] = [SSP_NIST_ID];
export const EXCEPTION_REFUSED_REASON =
  "3.12.4 is the system security plan itself: an enduring exception has to be described in the SSP (32 CFR 170.24(b)(1)(i)), and without an up to date SSP an assessment cannot be completed (170.24(c)(2)(i)(B)(5)), so neither an exception nor a temporary deficiency can make it MET";

/** Whether an enduring exception or temporary deficiency may count on a requirement with these NIST ids. */
export const exceptionAllowed = (nistIds: readonly string[]) =>
  !nistIds.some((n) => EXCEPTION_REFUSED_NIST_IDS.includes(n));

export const MET_EXCEPTION_LABEL: Record<MetExceptionKind, string> = {
  enduring_exception: "Enduring exception (described, with mitigations, in the SSP)",
  temporary_deficiency: "Temporary deficiency (addressed in an operational plan of action)",
};

export interface ControlState {
  status: ImplementationStatus;
  partialCredit?: PartialCreditKey | null;
  /** Level 2 only, with status "implemented": the basis on which an unmet objective is still MET. */
  metException?: MetExceptionKind | null;
  /** The SSP description and mitigations, or the operational plan of action; required for it to count. */
  metExceptionDetail?: string | null;
  /** SP 800-171A objective id -> result, as recorded on the requirement. */
  objectiveResults?: Readonly<Record<string, ObjectiveResult>> | null;
}

/** Whether a status counts as satisfied for scoring. */
export const isSatisfied = (s: ImplementationStatus) =>
  s === "implemented" || s === "not_applicable";

/** Objective ids recorded "not_met" on this requirement, sorted. */
export function objectivesNotMet(state: ControlState | undefined): string[] {
  const r = state?.objectiveResults;
  if (!r) return [];
  return Object.keys(r)
    .filter((k) => r[k] === "not_met")
    .sort();
}

/**
 * The recorded enduring exception or temporary deficiency, when it can count: status "implemented",
 * a kind, and a non-blank description.
 */
export function recordedException(state: ControlState | undefined): MetExceptionKind | null {
  if (state?.status !== "implemented" || !state.metException) return null;
  if (!(MET_EXCEPTION_KINDS as readonly string[]).includes(state.metException)) return null;
  return state.metExceptionDetail?.trim() ? state.metException : null;
}

/**
 * Whether the requirement is MET: its status says implemented or not applicable AND no assessment
 * objective is recorded "not_met" (32 CFR 170.24(b)(2)), or the unmet objectives are covered by a
 * described enduring exception or temporary deficiency (170.24(b)(1)(i)-(ii)).
 */
export function isMet(state: ControlState | undefined): boolean {
  if (!state || !isSatisfied(state.status)) return false;
  return objectivesNotMet(state).length === 0 || recordedException(state) !== null;
}

/** Points subtracted for one Level 2 requirement in the given state (0 when met). */
export function deductionFor(req: Level2Requirement, state: ControlState | undefined): number {
  if (isMet(state)) return 0;
  if (state?.status === "partially_implemented" && state.partialCredit) {
    const rule = PARTIAL_CREDIT_RULES.find(
      (r) => r.nistId === req.nistId && r.key === state.partialCredit,
    );
    if (rule) return Math.min(rule.deduction, req.weight);
  }
  return req.weight;
}

export interface Deduction {
  id: string;
  nistId: string;
  points: number;
  status: ImplementationStatus;
  partialCredit: PartialCreditKey | null;
}

export interface Level2Score {
  /** null when no score can be produced (no SSP). */
  score: number | null;
  /** The arithmetic result even when blocked, for planning views. Never report this to SPRS. */
  provisionalScore: number;
  maxScore: number;
  minScore: number;
  sspImplemented: boolean;
  deductions: Deduction[];
  counts: Record<ImplementationStatus, number>;
  /** Requirements nobody has assessed yet; they are scored as not implemented. */
  unassessed: number;
  /**
   * Requirements recorded as implemented or not applicable that have an objective recorded "not_met".
   * They are scored as NOT MET (full deduction); the status should be corrected or the objective
   * re-assessed before the score is entered in SPRS.
   */
  objectiveConflicts: ObjectiveConflict[];
  /** Requirements counted MET under 32 CFR 170.24(b)(1)(i)-(ii), with any objectives not met. */
  exceptions: RecordedException[];
}

export interface RecordedException {
  id: string;
  nistId: string;
  kind: MetExceptionKind;
  objectives: string[];
}

export interface ObjectiveConflict {
  id: string;
  /** NIST number for Level 2, the CMMC id for Level 1. */
  nistId: string;
  status: ImplementationStatus;
  objectives: string[];
}

function conflictOf(
  id: string,
  nistId: string,
  state: ControlState | undefined,
): ObjectiveConflict | null {
  if (!state || !isSatisfied(state.status) || recordedException(state)) return null;
  const objectives = objectivesNotMet(state);
  return objectives.length ? { id, nistId, status: state.status, objectives } : null;
}

const emptyCounts = (): Record<ImplementationStatus, number> => ({
  not_assessed: 0,
  not_implemented: 0,
  partially_implemented: 0,
  implemented: 0,
  not_applicable: 0,
});

export const MIN_SCORE = MAX_SCORE - LEVEL2_REQUIREMENTS.reduce((s, r) => s + r.weight, 0);

/** A Level 2 record as scored: an exception on a requirement that cannot carry one is dropped. */
function stateFor(
  req: Level2Requirement,
  states: ReadonlyMap<string, ControlState>,
): ControlState | undefined {
  const s = states.get(req.id);
  return s && !exceptionAllowed([req.nistId]) ? { ...s, metException: null } : s;
}

/** `states` is keyed by CMMC id ("AC.L2-3.1.1"). Missing entries are "not_assessed". */
export function scoreLevel2(states: ReadonlyMap<string, ControlState>): Level2Score {
  const counts = emptyCounts();
  const deductions: Deduction[] = [];
  const objectiveConflicts: ObjectiveConflict[] = [];
  const exceptions: RecordedException[] = [];
  let total = 0;
  for (const req of LEVEL2_REQUIREMENTS) {
    const state = stateFor(req, states);
    const status = state?.status ?? "not_assessed";
    counts[status]++;
    const points = deductionFor(req, state);
    const conflict = conflictOf(req.id, req.nistId, state);
    if (conflict) objectiveConflicts.push(conflict);
    const kind = recordedException(state);
    if (kind)
      exceptions.push({
        id: req.id,
        nistId: req.nistId,
        kind,
        objectives: objectivesNotMet(state),
      });
    if (!isMet(state)) {
      deductions.push({
        id: req.id,
        nistId: req.nistId,
        points,
        status,
        partialCredit: state?.partialCredit ?? null,
      });
    }
    total += points;
  }
  const ssp = LEVEL2_BY_NIST_ID.get(SSP_NIST_ID);
  const sspImplemented = !!ssp && isMet(stateFor(ssp, states));
  const provisionalScore = MAX_SCORE - total;
  return {
    score: sspImplemented ? provisionalScore : null,
    provisionalScore,
    maxScore: MAX_SCORE,
    minScore: MIN_SCORE,
    sspImplemented,
    deductions,
    counts,
    unassessed: counts.not_assessed,
    objectiveConflicts,
    exceptions,
  };
}

export interface PoamEligibility {
  eligible: boolean;
  reason: string;
}

/** May this Level 2 deficiency be carried on a POA&M under 32 CFR 170.21(a)(2)? */
export function poamEligibility(nistId: string, state: ControlState | undefined): PoamEligibility {
  const req = LEVEL2_BY_NIST_ID.get(nistId);
  if (!req) return { eligible: false, reason: "Unknown requirement" };
  if ((POAM_EXCLUDED_NIST_IDS as readonly string[]).includes(nistId)) {
    return {
      eligible: false,
      reason: "32 CFR 170.21(a)(2)(iii) excludes this requirement from POA&Ms",
    };
  }
  const points = deductionFor(req, state);
  if (points === 0) return { eligible: true, reason: "Requirement is met" };
  if (req.weight === 1) return { eligible: true, reason: "1-point requirement" };
  if (nistId === "3.13.11" && state?.partialCredit === "encryption_not_fips" && points === 3) {
    return { eligible: true, reason: "3.13.11 with encryption employed but not FIPS-validated" };
  }
  return {
    eligible: false,
    reason: `Point value ${points} is greater than 1; 32 CFR 170.21(a)(2)(ii) allows only 1-point requirements`,
  };
}

export interface ConditionalReadiness {
  /** The rule-based check passes: score >= 88 and every open deficiency may be on a POA&M. */
  meetsPoamRules: boolean;
  /** All 110 requirements met: a Final Level 2 (Self) self-assessment would need no POA&M. */
  allMet: boolean;
  score: number | null;
  blockers: { nistId: string; reason: string }[];
}

/**
 * Whether the current self-assessment data would satisfy the POA&M rules for a Conditional Level 2
 * (Self) status. This is a planning aid: the organization's affirming official makes the actual
 * self-assessment and affirmation in SPRS; this app does not determine or grant any status.
 */
export function conditionalReadiness(
  states: ReadonlyMap<string, ControlState>,
): ConditionalReadiness {
  const s = scoreLevel2(states);
  const blockers: { nistId: string; reason: string }[] = [];
  if (s.score === null)
    blockers.push({
      nistId: SSP_NIST_ID,
      reason: "No system security plan: no score can be produced",
    });
  else if (s.score < CONDITIONAL_MIN_SCORE)
    blockers.push({
      nistId: "*",
      reason: `Score ${s.score} is below ${CONDITIONAL_MIN_SCORE} (80% of 110)`,
    });
  for (const d of s.deductions) {
    if (d.points === 0) continue;
    const e = poamEligibility(d.nistId, states.get(d.id));
    if (!e.eligible) blockers.push({ nistId: d.nistId, reason: e.reason });
  }
  return {
    meetsPoamRules: blockers.length === 0,
    allMet: s.deductions.length === 0,
    score: s.score,
    blockers,
  };
}

export interface Level1Result {
  total: number;
  met: number;
  allMet: boolean;
  notMet: string[];
  /** Requirements recorded as met that have an objective recorded "not_met"; counted as not met. */
  objectiveConflicts: ObjectiveConflict[];
}

/** Level 1: pass/fail per requirement, no points, no POA&M (32 CFR 170.15, 170.21). */
export function scoreLevel1(states: ReadonlyMap<string, ControlState>): Level1Result {
  // 170.24(b)(1)(i)-(ii) is Level 2 scoring; Level 1 needs every requirement met, so a stray
  // exception on a Level 1 record is ignored.
  const get = (id: string): ControlState | undefined => {
    const s = states.get(id);
    return s && { ...s, metException: null };
  };
  const notMet = LEVEL1_REQUIREMENTS.filter((r) => !isMet(get(r.id))).map((r) => r.id);
  const objectiveConflicts = LEVEL1_REQUIREMENTS.map((r) =>
    conflictOf(r.id, r.id, get(r.id)),
  ).filter((c): c is ObjectiveConflict => c !== null);
  return {
    total: LEVEL1_REQUIREMENTS.length,
    met: LEVEL1_REQUIREMENTS.length - notMet.length,
    allMet: notMet.length === 0,
    notMet,
    objectiveConflicts,
  };
}

/** Closeout deadline for a conditional status reached on `conditionalDate` (YYYY-MM-DD). */
export function poamCloseoutDeadline(conditionalDate: string): string {
  const d = new Date(`${conditionalDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + POAM_CLOSEOUT_DAYS);
  return d.toISOString().slice(0, 10);
}
