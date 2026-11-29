// Incident response plan and tests: NIST SP 800-171 Rev. 2 3.6.1 (an operational incident-handling
// capability with preparation, detection, analysis, containment, recovery and user response
// activities), 3.6.2's objectives [c] and [d] (the authorities and the organizational officials to
// whom incidents are reported are identified) and 3.6.3 (test the incident response capability),
// plus the DFARS 252.204-7012(c)(3) medium assurance certificate a reporter needs before the 72-hour
// clock starts.
//
// The register (./incidents) records incidents that happened. This module is the readiness side an
// assessor asks for before any incident: who leads, who files on DIBNet and holds the certificate,
// who is told, what each phase does, and a dated record that the capability was tested.
//
// Honesty rules: the requirement and objective wording is the control library's (checked against
// NIST, ./controls/official-text.json); the 7012 quotes are verbatim substrings of the same DITA source
// ./incidents pins (sha256 99af021d…). NIST SP 800-171 Rev. 2 sets no test interval: 12 months is a
// default the shop changes, and every text that names it says so. Procedures are the shop's own words;
// nothing here writes them. A record-keeping aid, not legal advice. Pure; shared by Worker and SPA.

import { daysBetween, isIsoDate } from "./affirmation";
import { addMonths } from "./security-policies";

export const IR_CONTROL_IDS = ["3.6.1", "3.6.2", "3.6.3"] as const;
export const TEST_INTERVALS = [6, 12, 24] as const;
export const DEFAULT_TEST_INTERVAL = 12;
/** Amber this many days before the next test or the certificate's expiry. */
export const IR_DUE_SOON_DAYS = 60;
export const MAX_IR_TESTS_PER_ORG = 200;
export const MAX_IR_CONTACTS = 30;
export const MAX_IR_ACTIONS = 50;
export const IR_SHORT_MAX = 200;
export const IR_TEXT_MAX = 8000;

/** DFARS 252.204-7012 (MAY 2024), paragraph (c)(3), verbatim from the source ./incidents pins. */
export const IR_QUOTES = {
  certificate:
    "the Contractor or subcontractor shall have or acquire a DoD-approved medium assurance certificate to report cyber incidents.",
  certificateWhere:
    "For information on obtaining a DoD-approved medium assurance certificate, see https://public.cyber.mil/eca/.",
} as const;

/** The six activities 3.6.1 names, in its order, with the assessment objective letter each one is. */
export const IR_PHASES = [
  {
    key: "preparation",
    label: "Preparation",
    objective: "3.6.1[b]",
    hint: "What is ready before an incident: the people on this plan, the DIBNet certificate, logging that is on, backups that restore, a copy of this plan off the system.",
  },
  {
    key: "detection",
    label: "Detection",
    objective: "3.6.1[c]",
    hint: "How an incident gets noticed and to whom it is reported first: alerts, antivirus, the MSP's monitoring, a user who calls.",
  },
  {
    key: "analysis",
    label: "Analysis",
    objective: "3.6.1[d]",
    hint: "Who decides whether it is an incident, what it touched, and whether CUI or covered defense information was on those systems (which starts the 72-hour clock).",
  },
  {
    key: "containment",
    label: "Containment",
    objective: "3.6.1[e]",
    hint: "How affected machines and accounts are cut off without destroying evidence; images and packet captures kept (7012(e)).",
  },
  {
    key: "recovery",
    label: "Recovery",
    objective: "3.6.1[f]",
    hint: "Restore from known-good backups, reset credentials, confirm it is clean, and record lessons learned.",
  },
  {
    key: "user_response",
    label: "User response",
    objective: "3.6.1[g]",
    hint: "What staff do when they see something: who to call, what not to touch, and how they are told what happened.",
  },
] as const;
export type IrPhase = (typeof IR_PHASES)[number]["key"];
export const IR_PHASE_KEYS = IR_PHASES.map((p) => p.key) as IrPhase[];

export const IR_TEST_KINDS = ["tabletop", "walkthrough", "simulation", "live"] as const;
export type IrTestKind = (typeof IR_TEST_KINDS)[number];
export const IR_TEST_KIND_LABEL: Record<IrTestKind, string> = {
  tabletop: "Tabletop exercise",
  walkthrough: "Checklist walkthrough",
  simulation: "Simulation (a staged event on real systems)",
  live: "A real incident reviewed as a test",
};

export interface IrContact {
  /** "MSP", "cyber insurer", "outside counsel", "FBI field office"... */
  role: string;
  name: string;
  /** Phone or email, as written. */
  how: string;
}

export interface IrPlanFields {
  /** The incident response lead: a name or role. */
  lead: string;
  deputy: string;
  /** Who files the report at dibnet.dod.mil. */
  dibnetReporter: string;
  /** Who holds the DoD-approved medium assurance certificate (7012(c)(3)). */
  certificateHolder: string;
  /** YYYY-MM-DD the certificate expires, or null when not known. */
  certificateExpires: string | null;
  /** 3.6.2[d]: organizational officials to whom incidents are reported. */
  internalOfficials: string;
  /** 3.6.2[c]: authorities to whom incidents are reported (DoD via DIBNet, the prime, ...). */
  externalAuthorities: string;
  contacts: IrContact[];
  /** The shop's own procedure for each phase. */
  phases: Partial<Record<IrPhase, string>>;
  testIntervalMonths: number;
  /** YYYY-MM-DD the plan was approved, and by whom; null while a draft. */
  approvedOn: string | null;
  approvedBy: string;
}

export const EMPTY_PLAN: IrPlanFields = {
  lead: "",
  deputy: "",
  dibnetReporter: "",
  certificateHolder: "",
  certificateExpires: null,
  internalOfficials: "",
  externalAuthorities: "",
  contacts: [],
  phases: {},
  testIntervalMonths: DEFAULT_TEST_INTERVAL,
  approvedOn: null,
  approvedBy: "",
};

/** Prefilled into a new plan's external authorities: what 7012 itself names, for the shop to edit. */
export function defaultExternalAuthorities(role: "prime" | "sub" | "unknown"): string {
  const lines = [
    "DoD, through the cyber incident report at https://dibnet.dod.mil, within 72 hours of discovering a cyber incident that affects covered defense information (DFARS 252.204-7012(c)).",
  ];
  if (role !== "prime")
    lines.push(
      "As a subcontractor: the prime contractor (or next higher-tier subcontractor), given the DoD incident report number as soon as practicable (7012(m)(2)(ii)).",
    );
  return lines.join("\n");
}

export interface IrAction {
  text: string;
  owner: string;
  /** YYYY-MM-DD or null. */
  dueOn: string | null;
  doneOn: string | null;
}

export interface IrTestFields {
  heldOn: string;
  kind: IrTestKind;
  /** What was rehearsed: "ransomware on the CAM PC on a Friday night". */
  scenario: string;
  participants: string;
  /** The phases the test exercised. */
  phases: IrPhase[];
  /** What went well and what did not. */
  findings: string;
  actions: IrAction[];
}

export interface IrTestLike extends IrTestFields {
  id: string;
}

const len = (s: string, max: number, label: string, out: string[]) => {
  if (s.length > max) out.push(`${label} is longer than ${max} characters.`);
};

export function validatePlan(p: IrPlanFields): string[] {
  const out: string[] = [];
  for (const [k, label] of [
    ["lead", "The lead"],
    ["deputy", "The deputy"],
    ["dibnetReporter", "The DIBNet reporter"],
    ["certificateHolder", "The certificate holder"],
    ["approvedBy", "Approved by"],
  ] as const)
    len(p[k], IR_SHORT_MAX, label, out);
  len(p.internalOfficials, IR_TEXT_MAX, "Internal officials", out);
  len(p.externalAuthorities, IR_TEXT_MAX, "External authorities", out);
  for (const k of Object.keys(p.phases)) {
    if (!IR_PHASE_KEYS.includes(k as IrPhase)) out.push(`Unknown phase ${k}.`);
    else len(p.phases[k as IrPhase] ?? "", IR_TEXT_MAX, `The ${k} procedure`, out);
  }
  if (p.contacts.length > MAX_IR_CONTACTS)
    out.push(`A plan lists at most ${MAX_IR_CONTACTS} contacts.`);
  for (const c of p.contacts) {
    if (!c.role.trim() && !c.name.trim()) out.push("Each contact needs a role or a name.");
    len(c.role, IR_SHORT_MAX, "A contact's role", out);
    len(c.name, IR_SHORT_MAX, "A contact's name", out);
    len(c.how, IR_SHORT_MAX, "A contact's phone or email", out);
  }
  if (
    !Number.isInteger(p.testIntervalMonths) ||
    p.testIntervalMonths < 1 ||
    p.testIntervalMonths > 36
  )
    out.push("The test interval is a whole number of months from 1 to 36.");
  if (p.certificateExpires !== null && !isIsoDate(p.certificateExpires))
    out.push("The certificate's expiry is a date (YYYY-MM-DD).");
  if (p.approvedOn !== null && !isIsoDate(p.approvedOn))
    out.push("The approval date is a date (YYYY-MM-DD).");
  if (p.approvedOn && !p.approvedBy.trim()) out.push("Say who approved the plan.");
  return out;
}

/** Problems that stop approval: an assessor would find the plan incomplete. */
export function approvalProblems(p: IrPlanFields): string[] {
  const out: string[] = [];
  if (!p.lead.trim()) out.push("Name the incident response lead.");
  if (!p.dibnetReporter.trim()) out.push("Name who files the report at dibnet.dod.mil.");
  if (!p.internalOfficials.trim())
    out.push("List the officials inside the company who are told of incidents (3.6.2[d]).");
  if (!p.externalAuthorities.trim())
    out.push("List the authorities outside the company who are told (3.6.2[c]).");
  for (const ph of IR_PHASES)
    if (!p.phases[ph.key]?.trim())
      out.push(`Write the ${ph.label.toLowerCase()} procedure (${ph.objective}).`);
  return out;
}

export function validateTest(t: IrTestFields, today: string): string[] {
  const out: string[] = [];
  if (!isIsoDate(t.heldOn)) out.push("The test date is a date (YYYY-MM-DD).");
  else if (t.heldOn > today) out.push("A test is recorded once it has been held, not before.");
  if (!IR_TEST_KINDS.includes(t.kind)) out.push("Pick what kind of test it was.");
  if (!t.scenario.trim()) out.push("Say what scenario was tested.");
  len(t.scenario, IR_TEXT_MAX, "The scenario", out);
  len(t.participants, IR_TEXT_MAX, "Participants", out);
  len(t.findings, IR_TEXT_MAX, "Findings", out);
  for (const ph of t.phases) if (!IR_PHASE_KEYS.includes(ph)) out.push(`Unknown phase ${ph}.`);
  if (new Set(t.phases).size !== t.phases.length) out.push("A phase is listed twice.");
  if (t.actions.length > MAX_IR_ACTIONS) out.push(`A test has at most ${MAX_IR_ACTIONS} actions.`);
  for (const a of t.actions) {
    if (!a.text.trim()) out.push("Each action needs its text.");
    len(a.text, IR_TEXT_MAX, "An action", out);
    len(a.owner, IR_SHORT_MAX, "An action's owner", out);
    if (a.dueOn !== null && !isIsoDate(a.dueOn)) out.push("An action's due date is YYYY-MM-DD.");
    if (a.doneOn !== null && !isIsoDate(a.doneOn)) out.push("An action's done date is YYYY-MM-DD.");
  }
  return out;
}

export type IrTiming = "never" | "current" | "due_soon" | "overdue";
export type CertificateState = "unnamed" | "no_date" | "current" | "expiring" | "expired";

const latestTest = (tests: readonly Pick<IrTestFields, "heldOn">[]) =>
  tests
    .filter((t) => isIsoDate(t.heldOn))
    .reduce<string | null>((m, t) => (m === null || t.heldOn > m ? t.heldOn : m), null);

/** The next test date: the latest test plus the plan's interval, or null before the first test. */
export function nextTestDue(
  plan: Pick<IrPlanFields, "testIntervalMonths"> | null,
  tests: readonly Pick<IrTestFields, "heldOn">[],
): string | null {
  const last = latestTest(tests);
  if (!last) return null;
  return addMonths(last, plan?.testIntervalMonths ?? DEFAULT_TEST_INTERVAL);
}

export function certificateState(
  plan: Pick<IrPlanFields, "certificateHolder" | "certificateExpires"> | null,
  today: string,
): CertificateState {
  if (!plan?.certificateHolder.trim()) return "unnamed";
  if (!plan.certificateExpires) return "no_date";
  const days = daysBetween(today, plan.certificateExpires);
  if (days < 0) return "expired";
  if (days <= IR_DUE_SOON_DAYS) return "expiring";
  return "current";
}

export interface IrObjective {
  /** "3.6.1[a]" */
  objective: string;
  text: string;
  met: boolean;
  /** What in the workspace shows it, or what to do. */
  note: string;
}

/**
 * The 3.6.x assessment objectives this module can evidence, each read from the plan and the tests.
 * "Met" means the workspace holds a record an assessor can be shown, not that the capability works.
 * 3.6.2[a], [b], [e] and [f] (incidents tracked, documented and notified) are the register's; the
 * caller passes how many incidents it holds so the line can say so.
 */
export function irObjectives(
  plan: IrPlanFields | null,
  tests: readonly IrTestFields[],
  today: string,
  incidentCount: number,
): IrObjective[] {
  const p = plan ?? EMPTY_PLAN;
  const due = nextTestDue(p, tests);
  const out: IrObjective[] = [
    {
      objective: "3.6.1[a]",
      text: "an operational incident-handling capability is established.",
      met: !!p.approvedOn,
      note: p.approvedOn
        ? `The plan was approved on ${p.approvedOn}${p.approvedBy ? ` by ${p.approvedBy}` : ""}.`
        : "Approve the plan once every phase has a procedure.",
    },
  ];
  for (const ph of IR_PHASES) {
    const has = !!p.phases[ph.key]?.trim();
    out.push({
      objective: ph.objective,
      text: `the operational incident-handling capability includes ${ph.label === "User response" ? "user response activities" : ph.label.toLowerCase()}.`,
      met: has,
      note: has
        ? "The plan has a written procedure."
        : `Write the ${ph.label.toLowerCase()} procedure.`,
    });
  }
  out.push(
    {
      objective: "3.6.2[a]-[b]",
      text: "incidents are tracked and documented.",
      met: true,
      note:
        incidentCount > 0
          ? `The register holds ${incidentCount} ${incidentCount === 1 ? "incident" : "incidents"}.`
          : "The register is in place; no incidents are recorded.",
    },
    {
      objective: "3.6.2[c]",
      text: "authorities to whom incidents are to be reported are identified.",
      met: !!p.externalAuthorities.trim(),
      note: p.externalAuthorities.trim() ? "Listed in the plan." : "List them in the plan.",
    },
    {
      objective: "3.6.2[d]",
      text: "organizational officials to whom incidents are to be reported are identified.",
      met: !!p.internalOfficials.trim(),
      note: p.internalOfficials.trim() ? "Listed in the plan." : "List them in the plan.",
    },
  );
  const last = latestTest(tests);
  const overdue = due !== null && due < today;
  out.push({
    objective: "3.6.3[a]",
    text: "the incident response capability is tested.",
    met: last !== null && !overdue,
    note: !last
      ? "Record a first test: a one-hour tabletop exercise is enough to start."
      : overdue
        ? `The last test was ${last}; the next was due ${due}.`
        : `Last tested ${last}; next due ${due}.`,
  });
  return out;
}

/**
 * One line per 3.6.x requirement for the SSP, keyed "IR.L2-3.6.1" etc., read from the plan and the
 * tests on `today`. The SSP goes to primes and assessors, so these lines carry no names, no contact
 * details and no incident count or titles: only whether each record exists, its dates, and what is
 * still missing. They say what the workspace holds, not that the capability works.
 */
export function irSspLines(
  plan: IrPlanFields | null,
  tests: readonly IrTestFields[],
  today: string,
): Record<string, string> {
  const where = `Incident response records (Incidents tab, as of ${today})`;
  const ids = IR_CONTROL_IDS.map((n) => `IR.L2-${n}`);
  if (!plan && tests.length === 0)
    return Object.fromEntries(
      ids.map((id) => [id, `- ${where}: _No incident response plan or test recorded yet._`]),
    );
  const p = plan ?? EMPTY_PLAN;
  const missing = IR_PHASES.filter((ph) => !p.phases[ph.key]?.trim()).map((ph) =>
    ph.label.toLowerCase(),
  );
  const written = IR_PHASES.length - missing.length;
  const approval = !plan
    ? "no plan recorded yet."
    : p.approvedOn
      ? `plan approved on ${p.approvedOn}.`
      : "plan drafted, not approved yet.";
  const phases = `Written procedures for ${written} of ${IR_PHASES.length} activities (preparation, detection, analysis, containment, recovery, user response)${missing.length ? `; not yet written: ${missing.join(", ")}` : ""}.`;
  const listed = (s: string) => (s.trim() ? "listed in the plan" : "not yet listed");
  const cert = certificateState(plan, today);
  const certLine: Record<CertificateState, string> = {
    unnamed: "no holder named yet",
    no_date: "holder named, expiry date not recorded",
    current: `holder named, expires ${p.certificateExpires}`,
    expiring: `holder named, expires ${p.certificateExpires} (within ${IR_DUE_SOON_DAYS} days)`,
    expired: `holder named, expired ${p.certificateExpires}`,
  };
  const last = latestTest(tests);
  const due = nextTestDue(p, tests);
  const testLine = !last
    ? "No test recorded yet."
    : `Last tested ${last}; next test due ${due}${due !== null && due < today ? " (overdue)" : ""}.`;
  return {
    "IR.L2-3.6.1": `- ${where}: ${approval[0]?.toUpperCase()}${approval.slice(1)} ${phases}`,
    "IR.L2-3.6.2": `- ${where}: Incidents are recorded in the workspace's incident register, which tracks the DFARS 252.204-7012(c) 72-hour report clock. Authorities to whom incidents are reported: ${listed(p.externalAuthorities)}. Organizational officials to whom incidents are reported: ${listed(p.internalOfficials)}. DoD-approved medium assurance certificate (7012(c)(3)): ${certLine[cert]}.`,
    "IR.L2-3.6.3": `- ${where}: ${testLine} Test interval: every ${p.testIntervalMonths} months (the organization's choice; NIST SP 800-171 Rev. 2 sets none).`,
  };
}

export interface IrAttention {
  timing: IrTiming;
  lastTest: string | null;
  nextDue: string | null;
  certificate: CertificateState;
  certificateExpires: string | null;
  planApproved: boolean;
  openActions: number;
  overdueActions: number;
}

/** What the dashboard card reads. */
export function irAttention(
  plan: IrPlanFields | null,
  tests: readonly IrTestFields[],
  today: string,
): IrAttention {
  const nextDue = nextTestDue(plan, tests);
  let timing: IrTiming = "never";
  if (nextDue) {
    const days = daysBetween(today, nextDue);
    timing = days < 0 ? "overdue" : days <= IR_DUE_SOON_DAYS ? "due_soon" : "current";
  }
  let openActions = 0;
  let overdueActions = 0;
  for (const t of tests)
    for (const a of t.actions) {
      if (a.doneOn) continue;
      openActions++;
      if (a.dueOn && a.dueOn < today) overdueActions++;
    }
  return {
    timing,
    lastTest: latestTest(tests),
    nextDue,
    certificate: certificateState(plan, today),
    certificateExpires: plan?.certificateExpires ?? null,
    planApproved: !!plan?.approvedOn,
    openActions,
    overdueActions,
  };
}

const CERT_LINE: Record<CertificateState, string> = {
  unnamed: "No one is named as holding the DoD-approved medium assurance certificate.",
  no_date: "The certificate's expiry date is not recorded.",
  current: "Certificate current",
  expiring: "Certificate expires soon",
  expired: "Certificate expired",
};

/** One line for the plan's state, used here and by the dashboard card. */
export function irSummaryLine(a: IrAttention): string {
  const parts: string[] = [a.planApproved ? "Plan approved." : "Plan not approved yet."];
  if (a.timing === "never") parts.push("No test recorded.");
  else if (a.timing === "overdue") parts.push(`Test overdue since ${a.nextDue}.`);
  else parts.push(`Last tested ${a.lastTest}; next due ${a.nextDue}.`);
  if (a.certificate === "expired" || a.certificate === "expiring")
    parts.push(`${CERT_LINE[a.certificate]}: ${a.certificateExpires}.`);
  else if (a.certificate !== "current") parts.push(CERT_LINE[a.certificate]);
  if (a.overdueActions) parts.push(`${a.overdueActions} test action(s) overdue.`);
  return parts.join(" ");
}

export type IrDueKind = "test" | "certificate" | "action";

/** Calendar dates: a count per kind and date; never a scenario, an action's text or a name. */
export interface IrDueDate {
  kind: IrDueKind;
  due: string;
  count: number;
}

export function irDueDates(plan: IrPlanFields | null, tests: readonly IrTestFields[]): IrDueDate[] {
  const out: IrDueDate[] = [];
  const next = nextTestDue(plan, tests);
  if (next) out.push({ kind: "test", due: next, count: 1 });
  if (
    plan?.certificateHolder.trim() &&
    plan.certificateExpires &&
    isIsoDate(plan.certificateExpires)
  )
    out.push({ kind: "certificate", due: plan.certificateExpires, count: 1 });
  const byDate = new Map<string, number>();
  for (const t of tests)
    for (const a of t.actions)
      if (!a.doneOn && a.dueOn && isIsoDate(a.dueOn))
        byDate.set(a.dueOn, (byDate.get(a.dueOn) ?? 0) + 1);
  for (const [due, count] of [...byDate].sort(([a], [b]) => a.localeCompare(b)))
    out.push({ kind: "action", due, count });
  return out;
}

// ---------- documents ----------

const md = (s: string) =>
  s
    .replace(/\r\n?/g, "\n")
    .trim()
    .replace(/([\\`*_[\]<>|#])/g, "\\$1");
const block = (s: string) => md(s).split("\n").join("  \n");
const cell = (s: string) => md(s).replace(/\n+/g, " ") || "-";

const DISCLAIMER =
  "A record-keeping aid from CMMC Workspace, not legal advice. It files nothing with DoD: the report itself goes in at dibnet.dod.mil. NIST SP 800-171 Rev. 2 sets no test interval; the interval in this plan is the organization's choice.";

/** The incident response plan as Markdown: the 3.6.1 and 3.6.2 evidence an assessor asks to see. */
export function irPlanMarkdown(
  plan: IrPlanFields,
  { orgName, tests, today }: { orgName: string; tests: readonly IrTestFields[]; today: string },
): string {
  const L: string[] = [];
  L.push(`# Incident response plan: ${md(orgName)}`);
  L.push("");
  L.push(
    plan.approvedOn
      ? `Approved ${plan.approvedOn} by ${md(plan.approvedBy)}. Exported ${today}.`
      : `Draft, not approved. Exported ${today}.`,
  );
  L.push("");
  L.push(
    "Covers NIST SP 800-171 Rev. 2 requirements 3.6.1 (incident-handling capability), 3.6.2 (track, document and report incidents) and 3.6.3 (test the capability), and the reporting duties of DFARS 252.204-7012 where the contract includes it.",
  );
  L.push("");
  L.push("## 1. People");
  L.push("");
  L.push("| Role | Who |");
  L.push("|---|---|");
  L.push(`| Incident response lead | ${cell(plan.lead)} |`);
  L.push(`| Deputy | ${cell(plan.deputy)} |`);
  L.push(`| Files the report at dibnet.dod.mil | ${cell(plan.dibnetReporter)} |`);
  L.push(
    `| Holds the DoD-approved medium assurance certificate | ${cell(plan.certificateHolder)}${plan.certificateExpires ? `, expires ${plan.certificateExpires}` : ""} |`,
  );
  L.push("");
  L.push(
    `> DFARS 252.204-7012(c)(3): ${md(IR_QUOTES.certificate)} ${md(IR_QUOTES.certificateWhere)}`,
  );
  L.push("");
  L.push("## 2. Who is told");
  L.push("");
  L.push("**Inside the company (3.6.2[d]):**  ");
  L.push(block(plan.internalOfficials) || "_Not yet listed._");
  L.push("");
  L.push("**Outside the company (3.6.2[c]):**  ");
  L.push(block(plan.externalAuthorities) || "_Not yet listed._");
  L.push("");
  if (plan.contacts.length) {
    L.push("## 3. Contacts");
    L.push("");
    L.push("| Role | Name | Phone or email |");
    L.push("|---|---|---|");
    for (const c of plan.contacts) L.push(`| ${cell(c.role)} | ${cell(c.name)} | ${cell(c.how)} |`);
    L.push("");
  }
  L.push(`## ${plan.contacts.length ? 4 : 3}. Procedures (3.6.1)`);
  L.push("");
  for (const ph of IR_PHASES) {
    L.push(`### ${ph.label} (${ph.objective})`);
    L.push("");
    L.push(block(plan.phases[ph.key] ?? "") || "_Not yet written._");
    L.push("");
  }
  L.push(`## ${plan.contacts.length ? 5 : 4}. Testing (3.6.3)`);
  L.push("");
  const due = nextTestDue(plan, tests);
  L.push(
    `This plan is tested at least every ${plan.testIntervalMonths} months. ${due ? `Next test due ${due}.` : "No test is recorded yet."}`,
  );
  L.push("");
  const sorted = [...tests].sort((a, b) => b.heldOn.localeCompare(a.heldOn));
  if (sorted.length) {
    L.push("| Date | Kind | Scenario |");
    L.push("|---|---|---|");
    for (const t of sorted.slice(0, 10))
      L.push(`| ${t.heldOn} | ${IR_TEST_KIND_LABEL[t.kind]} | ${cell(t.scenario)} |`);
    L.push("");
  }
  L.push(`> ${DISCLAIMER}`);
  return `${L.join("\n")}\n`;
}

/** One test as a Markdown record: the 3.6.3 evidence. */
export function irTestMarkdown(t: IrTestFields, { orgName }: { orgName: string }): string {
  const L: string[] = [];
  L.push(`# Incident response test: ${t.heldOn}`);
  L.push("");
  L.push(
    `${md(orgName)}. NIST SP 800-171 Rev. 2 3.6.3, "Test the organizational incident response capability."`,
  );
  L.push("");
  L.push("| | |");
  L.push("|---|---|");
  L.push(`| Held | ${t.heldOn} |`);
  L.push(`| Kind | ${IR_TEST_KIND_LABEL[t.kind]} |`);
  L.push(`| Participants | ${cell(t.participants)} |`);
  const exercised = IR_PHASES.filter((p) => t.phases.includes(p.key)).map((p) => p.label);
  L.push(`| Phases exercised | ${exercised.join(", ") || "-"} |`);
  L.push("");
  L.push("## Scenario");
  L.push("");
  L.push(block(t.scenario));
  L.push("");
  if (t.findings.trim()) {
    L.push("## Findings");
    L.push("");
    L.push(block(t.findings));
    L.push("");
  }
  if (t.actions.length) {
    L.push("## Actions");
    L.push("");
    L.push("| Action | Owner | Due | Done |");
    L.push("|---|---|---|---|");
    for (const a of t.actions)
      L.push(`| ${cell(a.text)} | ${cell(a.owner)} | ${a.dueOn ?? "-"} | ${a.doneOn ?? "open"} |`);
    L.push("");
  }
  L.push(`> ${DISCLAIMER}`);
  return `${L.join("\n")}\n`;
}
