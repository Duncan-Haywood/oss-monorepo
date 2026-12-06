// Sub-subcontractor certificates: the certificates of insurance the contractor collects from its
// own lower-tier subcontractors. A subcontract (and the GC above it) usually makes the contractor
// responsible for its subs' insurance: a sub working without workers' compensation can land the
// claim on the contractor's own policy, and an insurer's premium audit charges the contractor for
// every uninsured sub's payroll. So a lapsed sub certificate is worth seeing before that sub is paid
// again. Pure: status is computed on read from the typed dates (sub_certificates), nothing looked
// up or verified.
//
// Rules:
// - Status uses the company's own certificate rule (insurance.ts certificateStatus): expired on and
//   after the expiry day, expiring within INSURANCE_EXPIRING_DAYS before it, else current.
// - A certificate covers one job (projectId) or every job (null): a sub sends one ACORD 25 a GC,
//   or a blanket one.
// - The gap check reads the lower-tier subcontracts the company already typed on its jobs' cost
//   pages (job_cost_commitments, kind "subcontract") on open jobs. Each one is expected to have a
//   current general liability and workers' compensation certificate (SUB_REQUIRED_KINDS) from the
//   same vendor, matched by name with punctuation, case and company suffixes (Inc, LLC...) ignored.
//   A sub exempt from workers' compensation (a sole proprietor with a state exemption certificate)
//   is recorded as a workers' compensation certificate with the exemption's expiry date and a note.
// - Archived certificates (replaced by a renewal) never count and are never warned about.
// - A certificate whose start date is after today does not cover today: the newest one in force
//   decides, so a renewal starting next week leaves last year's lapse reported as expired, and a
//   sub whose only certificate has not started is reported missing (redteam 2026-12-01). An
//   expiring certificate whose renewal is on file and starts by the expiry day is quiet.
// - Flow-down (sub-insurance-flow-down-limits): a job requirement the company marks "flows down"
//   (project_insurance_requirements.flows_down; the GC's subcontract usually makes the company
//   require of its subs what it must carry) applies to every subcontract on that job. Its coverage
//   joins the required kinds there, and a current certificate is checked against its limits and
//   endorsements with the same rules as the company's own (insurance-requirements.ts
//   checkRequirements: a limit not typed is "not recorded", never assumed met; the sub's own
//   umbrella counts only when the requirement says so). A certificate that falls short is the
//   problem "short", reported instead of "expiring" for the same row (it needs replacing anyway).
//   Nothing flows down unless the company ticks it: many subcontracts accept lower limits from
//   lower tiers, and a warning on every sub would be noise.
// PayApps reads only what the user typed from each certificate. It does not call the insurer.
import { certificateStatus, INSURANCE_KIND_LABELS, type InsuranceKind } from "./insurance";
import {
  type CertificateCoverage,
  checkRequirements,
  type InsuranceRequirement,
  requirementText,
} from "./insurance-requirements";

/** What a lower-tier subcontract is expected to have on file. */
export const SUB_REQUIRED_KINDS: readonly InsuranceKind[] = ["general_liability", "workers_comp"];

export interface SubCertificateInput {
  id: string;
  vendor: string;
  kind: InsuranceKind;
  /** The job it was issued for, or null for every job (a blanket certificate). */
  projectId: string | null;
  /** YYYY-MM-DD. */
  expiresOn: string;
  archived: boolean;
  /** What the certificate shows, for a flowed-down requirement's check; absent reads as not typed. */
  effectiveOn?: string | null;
  eachOccurrenceCents?: number | null;
  aggregateCents?: number | null;
  additionalInsured?: boolean;
  waiverOfSubrogation?: boolean;
  primaryNoncontributory?: boolean;
}

/** Each job's requirements that flow down to its subs, by project id. */
export type FlowDowns = Readonly<Record<string, readonly InsuranceRequirement[]>>;

export interface SubcontractInput {
  projectId: string;
  projectName: string;
  vendor: string;
}

const SUFFIXES = new Set([
  "inc",
  "incorporated",
  "llc",
  "ltd",
  "co",
  "corp",
  "corporation",
  "company",
  "lp",
  "llp",
  "pllc",
  "pc",
]);

/**
 * "ACE Drywall, Inc." and "Ace Drywall" are one vendor; "&" reads as "and"; "Müller" and "Muller"
 * are one. Letters outside A to Z are kept (accents folded off), never dropped: dropping them made
 * "Øst Drywall" the same company as "St. Drywall", which a merge would then fold together.
 */
export function vendorKey(name: string): string {
  let words = name
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  // "L.L.C.", "P.C." and "A.B.C." arrive as runs of single letters: join each run into one word
  // ("llc", "pc", "abc") so a dotted suffix is stripped like the plain one, wherever it sits.
  const joined: string[] = [];
  let inRun = false;
  for (const w of words) {
    const letter = /^\p{L}$/u.test(w);
    if (letter && inRun) joined[joined.length - 1] += w;
    else joined.push(w);
    inRun = letter;
  }
  words = joined;
  let stripped = false;
  while (words.length > 1 && SUFFIXES.has(words[words.length - 1] ?? "")) {
    words = words.slice(0, -1);
    stripped = true;
  }
  // "Smith & Co." is Smith: an "and" left dangling by a dropped suffix goes with it.
  if (stripped && words.length > 1 && words[words.length - 1] === "and") words = words.slice(0, -1);
  return words.join(" ");
}

export type SubGapProblem = "missing" | "expired" | "short" | "expiring";

export interface SubCertificateGap {
  vendor: string;
  projectId: string;
  projectName: string;
  kind: InsuranceKind;
  problem: SubGapProblem;
  /** The best certificate on file for it (latest expiry), when there is one. */
  certificateId: string | null;
  expiresOn: string | null;
  daysLeft: number | null;
  message: string;
  /** "short" only: the flowed-down requirement, and what the certificate on file lacks. */
  requirement?: InsuranceRequirement;
  shortfalls?: string[];
}

const PROBLEM_RANK: Record<SubGapProblem, number> = {
  missing: 0,
  expired: 1,
  short: 2,
  expiring: 3,
};

const coverage = (c: SubCertificateInput): CertificateCoverage => ({
  id: c.id,
  kind: c.kind,
  label: null,
  carrier: null,
  effectiveOn: c.effectiveOn ?? null,
  expiresOn: c.expiresOn,
  archived: c.archived,
  eachOccurrenceCents: c.eachOccurrenceCents ?? null,
  aggregateCents: c.aggregateCents ?? null,
  additionalInsured: c.additionalInsured ?? false,
  waiverOfSubrogation: c.waiverOfSubrogation ?? false,
  primaryNoncontributory: c.primaryNoncontributory ?? false,
});

/**
 * What a flowed-down requirement finds missing on a sub's certificates in force today (limits and
 * endorsements only: a missing or lapsed certificate is reported as such by the caller). Empty when
 * it is met, or when no certificate is in force (one that has not started yet is left alone).
 */
export function flowDownShortfalls(
  requirement: InsuranceRequirement,
  certificates: SubCertificateInput[],
  today: string,
): string[] {
  const [check] = checkRequirements([requirement], certificates.map(coverage), today);
  if (!check || check.met) return [];
  return check.gaps
    .filter((g) => g.kind === "limit" || g.kind === "limit_unknown" || g.kind === "endorsement")
    .map((g) => g.message.replace(/the job asks for/g, "the job's requirements ask for"));
}

/**
 * Each open-job subcontract's required coverages with no current certificate from that vendor for
 * that job (or a blanket one), or a current one short of a requirement the job flows down: missing
 * first, then expired, then short, then expiring, then by vendor and job.
 * One row per vendor, job and coverage, however many subcontracts the vendor has on the job.
 */
export function subCertificateGaps(
  subcontracts: SubcontractInput[],
  certificates: SubCertificateInput[],
  today: string,
  flowDowns: FlowDowns = {},
): SubCertificateGap[] {
  const active = certificates.filter((c) => !c.archived);
  const seen = new Set<string>();
  const out: SubCertificateGap[] = [];
  for (const s of subcontracts) {
    const key = vendorKey(s.vendor);
    if (!key) continue;
    const flowed = flowDowns[s.projectId] ?? [];
    const kinds = [
      ...SUB_REQUIRED_KINDS,
      ...flowed.map((r) => r.kind).filter((k) => !SUB_REQUIRED_KINDS.includes(k)),
    ];
    // The sub's certificates for this job (or blanket), every coverage: an umbrella may count.
    const theirs = active.filter(
      (c) => vendorKey(c.vendor) === key && (c.projectId === null || c.projectId === s.projectId),
    );
    for (const kind of kinds) {
      const id = `${key}\u0000${s.projectId}\u0000${kind}`;
      if (seen.has(id)) continue;
      seen.add(id);
      // The certificate that decides is the newest one already in force (no start date reads as
      // started): a renewal that starts next week does not cover today, so it must not hide a
      // lapse, nor stand in for a certificate when it is the only one on file.
      const ofKind = theirs
        .filter((c) => c.kind === kind)
        .sort((a, b) => b.expiresOn.localeCompare(a.expiresOn));
      const best = ofKind.find((c) => !c.effectiveOn || c.effectiveOn <= today);
      const upcoming = ofKind
        .filter((c) => c.effectiveOn && c.effectiveOn > today)
        .sort((a, b) => (a.effectiveOn as string).localeCompare(b.effectiveOn as string))[0];
      const label = INSURANCE_KIND_LABELS[kind].toLowerCase();
      if (!best && upcoming) {
        out.push({
          vendor: s.vendor,
          projectId: s.projectId,
          projectName: s.projectName,
          kind,
          problem: "missing",
          certificateId: upcoming.id,
          expiresOn: null,
          daysLeft: null,
          message: `${s.vendor}'s ${label} certificate on file starts ${upcoming.effectiveOn} (${s.projectName}); nothing on file covers today.`,
        });
        continue;
      }
      if (!best) {
        out.push({
          vendor: s.vendor,
          projectId: s.projectId,
          projectName: s.projectName,
          kind,
          problem: "missing",
          certificateId: null,
          expiresOn: null,
          daysLeft: null,
          message: `No ${label} certificate from ${s.vendor} on file for ${s.projectName}.`,
        });
        continue;
      }
      const st = certificateStatus(best.expiresOn, today);
      const requirement = flowed.find((r) => r.kind === kind);
      const shortfalls =
        requirement && st.status !== "expired"
          ? flowDownShortfalls(requirement, theirs, today)
          : [];
      if (requirement && shortfalls.length > 0) {
        out.push({
          vendor: s.vendor,
          projectId: s.projectId,
          projectName: s.projectName,
          kind,
          problem: "short",
          certificateId: best.id,
          expiresOn: best.expiresOn,
          daysLeft: st.daysLeft,
          message: `${s.vendor}'s ${label} certificate falls short of what ${s.projectName} flows down to subs: ${shortfalls.join(" ")}`,
          requirement,
          shortfalls,
        });
        continue;
      }
      if (st.status === "current") continue;
      // An expiring certificate with its renewal already on file, starting by the expiry day,
      // leaves no gap to chase.
      if (
        st.status === "expiring" &&
        upcoming &&
        (upcoming.effectiveOn as string) <= best.expiresOn
      )
        continue;
      const renewal =
        st.status === "expired" && upcoming
          ? ` The renewal on file starts ${upcoming.effectiveOn}; nothing covers the days before.`
          : " Get the renewal before paying them again.";
      out.push({
        vendor: s.vendor,
        projectId: s.projectId,
        projectName: s.projectName,
        kind,
        problem: st.status,
        certificateId: best.id,
        expiresOn: best.expiresOn,
        daysLeft: st.daysLeft,
        message:
          st.status === "expired"
            ? `${s.vendor}'s ${label} certificate expired ${best.expiresOn} (${s.projectName}).${renewal}`
            : `${s.vendor}'s ${label} certificate expires ${best.expiresOn}, in ${st.daysLeft} day${st.daysLeft === 1 ? "" : "s"} (${s.projectName}).`,
      });
    }
  }
  return out.sort(
    (a, b) =>
      PROBLEM_RANK[a.problem] - PROBLEM_RANK[b.problem] ||
      a.vendor.localeCompare(b.vendor) ||
      a.projectName.localeCompare(b.projectName) ||
      SUB_REQUIRED_KINDS.indexOf(a.kind) - SUB_REQUIRED_KINDS.indexOf(b.kind),
  );
}

export interface CertificateRequestInput {
  company: string;
  vendor: string;
  /** The coverages to send, with the job each is for (null: every job). */
  items: {
    kind: InsuranceKind;
    projectName: string | null;
    expiresOn: string | null;
    /** A flowed-down requirement the certificate on file falls short of: the line names it. */
    requirement?: InsuranceRequirement;
  }[];
  /** The GC to name as additional certificate holder, when one job is involved. */
  gcName?: string | null;
}

/**
 * The email asking a sub for current certificates: plain text the contractor sends from its own
 * email program (PayApps sends nothing). Lists each coverage once per job.
 */
export function certificateRequestEmail(v: CertificateRequestInput): {
  subject: string;
  body: string;
} {
  const lines = v.items.map((i) => {
    const what = INSURANCE_KIND_LABELS[i.kind];
    const job = i.projectName ? ` for ${i.projectName}` : "";
    if (i.requirement) {
      return `- ${requirementText(i.requirement)}${job} (the certificate we have does not show all of it)`;
    }
    const was = i.expiresOn ? ` (the one we have expired or expires ${i.expiresOn})` : "";
    return `- ${what}${job}${was}`;
  });
  const holder = v.gcName
    ? `Please show ${v.company} as certificate holder, and ${v.gcName} and ${v.company} as additional insured where the subcontract requires it.`
    : `Please show ${v.company} as certificate holder, and as additional insured where the subcontract requires it.`;
  return {
    subject: `Certificate of insurance needed: ${v.vendor}`,
    body: [
      `Hello ${v.vendor},`,
      "",
      "Before we can process your next payment we need a current certificate of insurance for:",
      ...lines,
      "",
      holder,
      "Your agent can send it to this address.",
      "",
      "Thank you,",
      v.company,
    ].join("\n"),
  };
}

/** One lower-tier sub with insurance gaps, as the weekly email lists it. */
export interface SubToChase {
  vendor: string;
  /** This sub's gaps, in subCertificateGaps order (missing, expired, short, expiring). */
  gaps: SubCertificateGap[];
  /** The worst problem among them. */
  problem: SubGapProblem;
}

/** Phrases listed per sub in the email before the rest are counted. */
export const MAX_SUB_GAP_PHRASES = 4;

/**
 * The gaps grouped one row a sub (names matched as vendorKey does), the subs with a missing
 * certificate first, then expired, then short of a flowed-down requirement, then expiring, then by name: the page's "Subs to chase" list.
 */
export function subsToChase(gaps: SubCertificateGap[]): SubToChase[] {
  const byKey = new Map<string, SubToChase>();
  for (const g of gaps) {
    const key = vendorKey(g.vendor);
    const row = byKey.get(key);
    if (row) {
      row.gaps.push(g);
      if (PROBLEM_RANK[g.problem] < PROBLEM_RANK[row.problem]) row.problem = g.problem;
    } else {
      byKey.set(key, { vendor: g.vendor, gaps: [g], problem: g.problem });
    }
  }
  return [...byKey.values()].sort(
    (a, b) => PROBLEM_RANK[a.problem] - PROBLEM_RANK[b.problem] || a.vendor.localeCompare(b.vendor),
  );
}

/**
 * One phrase per coverage, problem and date, naming every job it applies to: a blanket certificate
 * that lapsed is one line, not one per job.
 */
function gapPhrases(gaps: SubCertificateGap[]): string[] {
  const groups = new Map<string, { gap: SubCertificateGap; jobs: string[] }>();
  for (const g of gaps) {
    const key = `${g.kind}\u0000${g.problem}\u0000${g.expiresOn ?? ""}`;
    const job = g.projectName.trim();
    const group = groups.get(key);
    if (!group) groups.set(key, { gap: g, jobs: [job] });
    else if (!group.jobs.includes(job)) group.jobs.push(job);
  }
  return [...groups.values()].map(({ gap: g, jobs }) => {
    const label = INSURANCE_KIND_LABELS[g.kind].toLowerCase();
    const where = jobs.join(", ");
    if (g.problem === "missing") return `no ${label} certificate for ${where}`;
    if (g.problem === "expired") return `${label} expired ${g.expiresOn} (${where})`;
    if (g.problem === "short") return `${label} below the job's requirements (${where})`;
    const days = g.daysLeft ?? 0;
    const when = days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`;
    return `${label} expires ${g.expiresOn}, ${when} (${where})`;
  });
}

/**
 * "Ace Drywall: no workers' compensation certificate for Main St; general liability expired
 * 2026-11-20 (Oak Ave, Main St)." At most MAX_SUB_GAP_PHRASES phrases a sub, then "and N more".
 */
export function subToChaseText(s: SubToChase): string {
  const all = gapPhrases(s.gaps);
  const shown = all.slice(0, MAX_SUB_GAP_PHRASES);
  const rest = all.length - shown.length;
  const more = rest > 0 ? `; and ${rest} more` : "";
  return `${s.vendor.trim()}: ${shown.join("; ")}${more}.`;
}

/**
 * One job's gaps, for its job-cost page: the subcontracts on that job with a coverage missing,
 * expired, short of what the job flows down, or expiring. A missing certificate counts only once the company keeps any sub certificate
 * (archived included), the weekly email's rule (cash-digest.ts): a company that types subcontracts
 * for job costing and tracks insurance elsewhere would otherwise see every sub flagged.
 */
export function jobSubCertificateGaps(
  subcontracts: SubcontractInput[],
  certificates: SubCertificateInput[],
  projectId: string,
  today: string,
  flowDowns: FlowDowns = {},
): SubCertificateGap[] {
  const keeps = certificates.length > 0;
  return subCertificateGaps(
    subcontracts.filter((s) => s.projectId === projectId),
    certificates,
    today,
    flowDowns,
  ).filter((g) => g.problem !== "missing" || keeps);
}

/**
 * The gaps of the sub a cost is being entered for, by name as vendorKey matches it ("Ace Drywall
 * Inc" finds "ACE Drywall, LLC"). Empty for a blank name or a vendor with none.
 */
export function gapsForVendor(gaps: SubCertificateGap[], vendor: string): SubCertificateGap[] {
  const key = vendorKey(vendor);
  if (!key) return [];
  return gaps.filter((g) => vendorKey(g.vendor) === key);
}

/**
 * The warning shown before a cost is entered against a sub with a gap: "Ace Drywall: general
 * liability expired 2026-11-20; no workers' compensation certificate. Get a current certificate
 * before paying them." Null when there is none. Expiring-only gaps ask for the renewal instead.
 */
export function payWarningText(gaps: SubCertificateGap[]): string | null {
  if (gaps.length === 0) return null;
  const vendor = (gaps[0]?.vendor ?? "").trim();
  const phrases = gaps.map((g) => {
    const label = INSURANCE_KIND_LABELS[g.kind].toLowerCase();
    if (g.problem === "missing") return `no ${label} certificate on file`;
    if (g.problem === "expired") return `${label} expired ${g.expiresOn}`;
    if (g.problem === "short") return `${label} below the job's requirements`;
    const days = g.daysLeft ?? 0;
    const when = days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`;
    return `${label} expires ${g.expiresOn}, ${when}`;
  });
  const ask = gaps.some((g) => g.problem === "missing" || g.problem === "expired")
    ? "Get a current certificate before paying them."
    : gaps.some((g) => g.problem === "short")
      ? "Get a certificate that meets the job's requirements before paying them."
      : "Ask for the renewal before the next payment.";
  return `${vendor}: ${phrases.join("; ")}. ${ask}`;
}

/**
 * The subs with an insurance gap on this job among QuickBooks lines about to be imported: each
 * vendor once (as first written), in the order its lines appear. A credit (negative amount) is
 * left out, since nobody is paid by it, and so is a line with no vendor.
 */
export function vendorsWithGaps(
  lines: { vendor: string | null; amountCents: number }[],
  gaps: SubCertificateGap[],
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const l of lines) {
    if (!l.vendor || l.amountCents <= 0) continue;
    const key = vendorKey(l.vendor);
    if (!key || seen.has(key)) continue;
    if (gapsForVendor(gaps, l.vendor).length === 0) continue;
    seen.add(key);
    out.push(l.vendor.trim());
  }
  return out;
}

/**
 * The line under "Import n as costs" when a ticked line is from a sub with a gap: importing records
 * a bill already in QuickBooks, and the warning is about paying it. Null when there is none.
 */
export function importGapText(vendors: string[]): string | null {
  if (vendors.length === 0) return null;
  const names =
    vendors.length === 1
      ? vendors[0]
      : vendors.length === 2
        ? `${vendors[0]} and ${vendors[1]}`
        : `${vendors.slice(0, -1).join(", ")} and ${vendors[vendors.length - 1]}`;
  const verb = vendors.length === 1 ? "has" : "have";
  return `${names} ${verb} an insurance gap on this job (see the lines above). Importing records the cost; check their certificates before the bill is paid.`;
}
