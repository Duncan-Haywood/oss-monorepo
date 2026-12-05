// Answers to a prime's CMMC supplier questionnaire, from the workspace's own records. Pure.
//
// Every year a prime (or its supply-chain portal) sends its subcontractors the same handful of
// questions: which CMMC level and status you hold, the SPRS score and when you affirmed, when the
// next affirmation is due, whether a POA&M is open, which cloud services hold CUI and how they meet
// FedRAMP Moderate, whether you can report an incident within 72 hours, and whether you flow the
// clause down to your own suppliers. Each answer already sits somewhere in the workspace (the
// Affirmations, POA&M, Providers, Incidents and Suppliers tabs). This module gathers them, names the
// record each answer comes from, and says "not recorded" instead of guessing when nothing is there.
//
// The question wording is this app's own summary of what such questionnaires ask, each tied to the
// clause it comes from by number only (no clause text is quoted here). Nothing is computed that the
// shop did not record, except two things the app already computes elsewhere and labels as its own:
// the workspace's score today (scoring.ts) and the due dates (affirmation.ts). SPRS is the record a
// prime checks under DFARS 252.204-7021; the answers say so.

import {
  type AffirmationLike,
  affirmationSchedule,
  CMMC_STATUS_LABEL,
  type Deadline,
} from "./affirmation";
import { type CertificateState, certificateState } from "./incident-response";
import { checkSuppliers, needsFlowdown, type SupplierLike } from "./suppliers";

export type AnswerState = "answered" | "attention" | "not_recorded";

export interface CustomerAnswer {
  key: string;
  question: string;
  /** The clause or rule the question comes from, by number. */
  basis: string;
  answer: string;
  /** The tab and record the answer was read from. */
  source: string;
  state: AnswerState;
  /** For "attention" and "not_recorded": what to do before sending. */
  fix?: string;
}

export interface CustomerAnswersAffirmation extends AffirmationLike {
  officialName: string;
  officialTitle: string;
  sprsScore: number | null;
}

export interface CustomerAnswersProvider {
  name: string;
  data: "cui" | "spd" | "neither";
  isCsp: boolean;
  fedrampBasis: string;
}

export interface CustomerAnswersInput {
  today: string;
  orgName: string;
  legalName: string;
  cageCode: string;
  /** The level the workspace is set up for (Settings). */
  targetLevel: 1 | 2;
  affirmations: readonly CustomerAnswersAffirmation[];
  /** The Level 2 score the workspace computes today; null when it cannot (no SSP) or Level 1. */
  workspaceScore: number | null;
  /** Whether requirement 3.12.4 (the SSP) is recorded implemented. Level 2 only. */
  sspImplemented: boolean;
  poam: readonly { status: "open" | "closed"; scheduledCompletion: string }[];
  providers: readonly CustomerAnswersProvider[];
  suppliers: readonly SupplierLike[];
  incidentPlan: {
    dibnetReporter: string;
    certificateHolder: string;
    certificateExpires: string | null;
    approvedOn: string | null;
  } | null;
}

export interface CustomerAnswers {
  today: string;
  level: 1 | 2;
  answers: CustomerAnswer[];
  /** How many answers need attention or are not recorded. */
  open: number;
}

const byAffirmed = (a: CustomerAnswersAffirmation, b: CustomerAnswersAffirmation) =>
  a.affirmedOn === b.affirmedOn ? 0 : a.affirmedOn < b.affirmedOn ? -1 : 1;

const levelName = (level: 1 | 2) => (level === 1 ? "Level 1 (Self)" : "Level 2 (Self)");

const dueLine = (d: Deadline) =>
  `${d.label}: ${d.due}${d.state === "overdue" ? ` (overdue by ${-d.daysLeft} days)` : d.state === "due_soon" ? ` (in ${d.daysLeft} days)` : ""}`;

export function customerAnswers(input: CustomerAnswersInput): CustomerAnswers {
  const { today } = input;
  const level = input.targetLevel;
  const answers: CustomerAnswer[] = [];
  const add = (a: CustomerAnswer) => answers.push(a);

  // 1. Who you are.
  const name = input.legalName.trim() || input.orgName.trim();
  const cage = input.cageCode.trim();
  add({
    key: "company",
    question: "Legal name and CAGE code",
    basis: "SPRS records are kept by CAGE code (DFARS 252.204-7019, -7020)",
    answer: cage ? `${name}, CAGE ${cage}` : name,
    source: "Settings (legal name, CAGE code)",
    state: cage && input.legalName.trim() ? "answered" : "not_recorded",
    fix:
      cage && input.legalName.trim() ? undefined : "Add the legal name and CAGE code in Settings.",
  });

  // 2-3. Status and affirmation: the latest record at the workspace's level, else the other level.
  const atLevel = (l: 1 | 2) => input.affirmations.filter((a) => a.level === l).sort(byAffirmed);
  const mine = atLevel(level).length ? atLevel(level) : atLevel(level === 2 ? 1 : 2);
  const last = mine.at(-1) ?? null;
  const shownLevel: 1 | 2 = last?.level ?? level;
  if (!last) {
    const none = "No SPRS affirmation recorded in the workspace.";
    add({
      key: "status",
      question: "CMMC level and status, and the CMMC Status Date",
      basis: "DFARS 252.204-7021(b); 32 CFR 170.15-170.16",
      answer: none,
      source: "Affirmations tab",
      state: "not_recorded",
      fix: "Record the affirmation your affirming official made in SPRS (Affirmations tab), or tell the prime when it will be made.",
    });
    add({
      key: "affirmation",
      question: "Date of the latest affirmation in SPRS, and the affirming official",
      basis: "32 CFR 170.22",
      answer: none,
      source: "Affirmations tab",
      state: "not_recorded",
      fix: "Record the affirmation on the Affirmations tab.",
    });
  } else {
    const wrongLevel = last.level !== level;
    add({
      key: "status",
      question: "CMMC level and status, and the CMMC Status Date",
      basis: "DFARS 252.204-7021(b); 32 CFR 170.15-170.16",
      answer: `${CMMC_STATUS_LABEL[last.cmmcStatus]} ${levelName(last.level)}, CMMC Status Date ${last.cmmcStatusDate}. The prime can confirm it in SPRS.`,
      source: `Affirmations tab, record affirmed ${last.affirmedOn}`,
      state: wrongLevel || last.cmmcStatus === "conditional" ? "attention" : "answered",
      fix: wrongLevel
        ? `The workspace is set up for Level ${level} but the latest affirmation is Level ${last.level}. Check which level the prime's contract asks for.`
        : last.cmmcStatus === "conditional"
          ? "A Conditional status stays current for 180 days; give the prime the closeout date below as well."
          : undefined,
    });
    const official = [last.officialName.trim(), last.officialTitle.trim()]
      .filter(Boolean)
      .join(", ");
    add({
      key: "affirmation",
      question: "Date of the latest affirmation in SPRS, and the affirming official",
      basis: "32 CFR 170.22",
      answer: `${last.affirmedOn}${official ? `, by ${official}` : ""}.`,
      source: `Affirmations tab, record affirmed ${last.affirmedOn}`,
      state: "answered",
    });
  }

  // 4. Score (Level 2 only).
  if (shownLevel === 2) {
    const scored = atLevel(2).filter((a) => a.sprsScore !== null);
    const s = scored.at(-1) ?? null;
    const today2 =
      input.workspaceScore === null
        ? "The workspace cannot compute a score today (no SSP recorded as implemented, requirement 3.12.4)."
        : `The workspace computes ${input.workspaceScore} today.`;
    if (!s) {
      add({
        key: "score",
        question: "SPRS score (NIST SP 800-171 DoD Assessment Methodology) and its date",
        basis: "DFARS 252.204-7019, -7020",
        answer: `No SPRS score recorded with an affirmation. ${today2}`,
        source: "Affirmations tab; Controls tab (score)",
        state: "not_recorded",
        fix: "Record the score your affirming official entered in SPRS with the affirmation.",
      });
    } else {
      const differs = input.workspaceScore !== null && input.workspaceScore !== s.sprsScore;
      add({
        key: "score",
        question: "SPRS score (NIST SP 800-171 DoD Assessment Methodology) and its date",
        basis: "DFARS 252.204-7019, -7020",
        answer: `${s.sprsScore} out of 110, entered in SPRS with the affirmation of ${s.affirmedOn}. ${today2}`,
        source: `Affirmations tab, record affirmed ${s.affirmedOn}; Controls tab (score today)`,
        state: differs || input.workspaceScore === null ? "attention" : "answered",
        fix: differs
          ? "The score in SPRS and the workspace's score today differ. Give the prime the SPRS figure, and if the workspace's is lower, ask your affirming official whether SPRS needs updating."
          : input.workspaceScore === null
            ? "Record requirement 3.12.4 (the SSP) so the workspace can score; without it no score can be reported."
            : undefined,
      });
    }
  }

  // 5. Due dates.
  if (last) {
    const sched = affirmationSchedule(input.affirmations, shownLevel, today);
    const overdue = sched.deadlines.filter((d) => d.state === "overdue");
    add({
      key: "due",
      question: "When the next affirmation and self-assessment are due",
      basis: "32 CFR 170.22(a); 170.15(a)(1) or 170.16(a)(1)",
      answer: `${sched.deadlines.map(dueLine).join("; ")}. Dates computed by the workspace from the recorded affirmations.`,
      source: "Affirmations tab (due dates)",
      state: overdue.length ? "attention" : "answered",
      fix: overdue.length
        ? `Past due: ${overdue.map((d) => d.label.toLowerCase()).join("; ")}. A status whose affirmation has lapsed is not current under DFARS 252.204-7021; settle it before answering.`
        : undefined,
    });
  }

  // 6. POA&M and SSP (Level 2 only).
  if (shownLevel === 2) {
    const open = input.poam.filter((p) => p.status === "open");
    const late = open.filter((p) => p.scheduledCompletion < today);
    const closeout =
      last && last.level === 2 && last.cmmcStatus === "conditional"
        ? affirmationSchedule(input.affirmations, 2, today).deadlines.find(
            (d) => d.key === "poam_closeout",
          )
        : undefined;
    add({
      key: "poam",
      question: "Open plan of action and milestones (POA&M) items, and when they close",
      basis: "32 CFR 170.21",
      answer: open.length
        ? `${open.length} open item${open.length === 1 ? "" : "s"}, the last scheduled to close ${open
            .map((p) => p.scheduledCompletion)
            .sort()
            .at(
              -1,
            )}${late.length ? `; ${late.length} past its scheduled date` : ""}.${closeout ? ` Closeout self-assessment due ${closeout.due} (180 days from the Conditional status date).` : ""}`
        : `No open items.${closeout ? ` Closeout self-assessment due ${closeout.due}.` : ""}`,
      source: "POA&M tab",
      state: late.length ? "attention" : "answered",
      fix: late.length
        ? "Close or re-date the late items before giving the prime a date."
        : undefined,
    });
    add({
      key: "ssp",
      question: "A System Security Plan for the systems that handle CUI",
      basis: "NIST SP 800-171 Rev. 2, requirement 3.12.4",
      answer: input.sspImplemented
        ? "Yes. Requirement 3.12.4 is recorded as implemented; the SSP is generated from the workspace (SSP tab)."
        : "Requirement 3.12.4 is not recorded as implemented.",
      source: "Controls tab, CA.L2-3.12.4",
      state: input.sspImplemented ? "answered" : "attention",
      fix: input.sspImplemented
        ? undefined
        : "Without an SSP there is no score to report. Generate the SSP, review it and mark 3.12.4.",
    });
  }

  // 7. Cloud services that hold CUI.
  const cuiCsps = input.providers.filter((p) => p.data === "cui" && p.isCsp);
  const noBasis = cuiCsps.filter((p) => !p.fedrampBasis.trim());
  add({
    key: "cloud",
    question:
      "Cloud services that store, process or transmit CUI, and how each meets FedRAMP Moderate",
    basis: "DFARS 252.204-7012(b)(2)(ii)(D); 32 CFR 170.19(c)(2)",
    answer: cuiCsps.length
      ? cuiCsps
          .map((p) => `${p.name}: ${p.fedrampBasis.trim() || "FedRAMP basis not recorded"}`)
          .join("; ")
      : input.providers.length
        ? "None. No cloud provider on the Providers tab is recorded as handling CUI."
        : "No providers recorded.",
    source: "Providers tab",
    state: noBasis.length
      ? "attention"
      : !input.providers.length && level === 2
        ? "not_recorded"
        : "answered",
    fix: noBasis.length
      ? `Record the FedRAMP Moderate authorization or equivalency for ${noBasis.map((p) => p.name).join(", ")}.`
      : !input.providers.length && level === 2
        ? "List your email, file storage and IT providers on the Providers tab, even if none holds CUI."
        : undefined,
  });

  // 8. Incident reporting (DFARS 252.204-7012(c)).
  const p = input.incidentPlan;
  const cert: CertificateState = certificateState(
    p ? { certificateHolder: p.certificateHolder, certificateExpires: p.certificateExpires } : null,
    today,
  );
  const certText: Record<CertificateState, string> = {
    unnamed: "no medium assurance certificate holder named",
    no_date: "a medium assurance certificate holder is named; expiry not recorded",
    current: `a medium assurance certificate is held, expiring ${p?.certificateExpires}`,
    expiring: `a medium assurance certificate is held, expiring soon (${p?.certificateExpires})`,
    expired: `the medium assurance certificate expired ${p?.certificateExpires}`,
  };
  const reporter = !!p?.dibnetReporter.trim();
  add({
    key: "incident",
    question:
      "Ability to report a cyber incident to DoD within 72 hours, and a medium assurance certificate",
    basis: "DFARS 252.204-7012(c)",
    answer: p
      ? `Incident response plan ${p.approvedOn ? `approved ${p.approvedOn}` : "drafted, not approved"}; ${reporter ? "a person is named to file at dibnet.dod.mil" : "nobody named to file at dibnet.dod.mil"}; ${certText[cert]}. The register tracks the 72-hour clock per incident.`
      : "No incident response plan recorded.",
    source: "Incidents tab (incident response plan)",
    state: !p
      ? "not_recorded"
      : !reporter || cert === "unnamed" || cert === "expired" || !p.approvedOn
        ? "attention"
        : "answered",
    fix: !p
      ? "Write the incident response plan on the Incidents tab: who files the report and who holds the certificate."
      : !reporter || cert === "unnamed" || cert === "expired" || !p.approvedOn
        ? "Name who files the report and who holds a current certificate, and approve the plan."
        : undefined,
  });

  // 9. Flow-down to your own suppliers.
  const check = checkSuppliers([...input.suppliers], today);
  const flowNames = input.suppliers.filter(needsFlowdown).length;
  add({
    key: "flowdown",
    question:
      "Whether you flow CMMC requirements down to your own subcontractors and check their status",
    basis: "DFARS 252.204-7021(f)",
    answer: !input.suppliers.length
      ? "No subcontractors or suppliers recorded."
      : flowNames
        ? `${flowNames} supplier${flowNames === 1 ? " receives" : "s receive"} FCI or CUI with their orders; ${check.ready} of them have the level, a current status, the clause in the order and a check before award on file. The supplier list (Suppliers tab, CSV) shows each.`
        : `${check.total} supplier${check.total === 1 ? "" : "s"} recorded; none receives FCI or CUI with its orders (or all supply COTS items), so none needs the clause.`,
    source: "Suppliers tab",
    state: !input.suppliers.length
      ? "not_recorded"
      : check.ready < check.flowdown
        ? "attention"
        : "answered",
    fix: !input.suppliers.length
      ? "List the shops you send drawings or work to (platers, heat treaters, other machine shops) on the Suppliers tab."
      : check.ready < check.flowdown
        ? `${check.flowdown - check.ready} supplier${check.flowdown - check.ready === 1 ? " has" : "s have"} a gap; the Suppliers tab lists them.`
        : undefined,
  });

  return {
    today,
    level: shownLevel,
    answers,
    open: answers.filter((a) => a.state !== "answered").length,
  };
}

// ---------- downloads ----------

const csvCell = (v: string) => {
  const guarded = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

const STATE_LABEL: Record<AnswerState, string> = {
  answered: "Answered",
  attention: "Check before sending",
  not_recorded: "Not recorded",
};

/** The answers as CSV, to paste into a prime's portal or spreadsheet. Formula cells are guarded. */
export function customerAnswersCsv(a: CustomerAnswers): string {
  const head = ["Question", "Answer", "Basis", "From", "State", "To do"];
  const rows = a.answers.map((x) => [
    x.question,
    x.answer,
    x.basis,
    x.source,
    STATE_LABEL[x.state],
    x.fix ?? "",
  ]);
  return `${[head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const md = (s: string) =>
  s
    .replace(/\r\n?/g, "\n")
    .replace(/\n+/g, " ")
    .trim()
    .replace(/([\\`*_[\]<>|#])/g, "\\$1");

export const CUSTOMER_ANSWERS_NOTE =
  "Prepared from the organization's own records in CMMC Workspace. It is not a CMMC certification or assessment and files nothing with DoD; SPRS is the record a prime checks.";

/** The answers as Markdown (and from it a Word file), to attach to the reply. Only answered rows' text and the open items' notes. */
export function customerAnswersMarkdown(a: CustomerAnswers, orgName: string): string {
  const L: string[] = [];
  L.push(`# CMMC supplier information: ${md(orgName)}`);
  L.push("");
  L.push(`As of ${a.today}. ${CUSTOMER_ANSWERS_NOTE}`);
  L.push("");
  L.push("| Question | Answer |");
  L.push("|---|---|");
  for (const x of a.answers) L.push(`| ${md(x.question)} | ${md(x.answer)} |`);
  L.push("");
  return L.join("\n");
}
