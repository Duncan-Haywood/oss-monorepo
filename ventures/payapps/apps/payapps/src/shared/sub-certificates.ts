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
// PayApps reads only what the user typed from each certificate. It does not call the insurer.
import { certificateStatus, INSURANCE_KIND_LABELS, type InsuranceKind } from "./insurance";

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
}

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
  while (words.length > 1 && SUFFIXES.has(words[words.length - 1] ?? "")) {
    words = words.slice(0, -1);
  }
  return words.join(" ");
}

export type SubGapProblem = "missing" | "expired" | "expiring";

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
}

const PROBLEM_RANK: Record<SubGapProblem, number> = { missing: 0, expired: 1, expiring: 2 };

/**
 * Each open-job subcontract's required coverages with no current certificate from that vendor for
 * that job (or a blanket one): missing first, then expired, then expiring, then by vendor and job.
 * One row per vendor, job and coverage, however many subcontracts the vendor has on the job.
 */
export function subCertificateGaps(
  subcontracts: SubcontractInput[],
  certificates: SubCertificateInput[],
  today: string,
): SubCertificateGap[] {
  const active = certificates.filter((c) => !c.archived);
  const seen = new Set<string>();
  const out: SubCertificateGap[] = [];
  for (const s of subcontracts) {
    const key = vendorKey(s.vendor);
    if (!key) continue;
    for (const kind of SUB_REQUIRED_KINDS) {
      const id = `${key}\u0000${s.projectId}\u0000${kind}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const best = active
        .filter(
          (c) =>
            c.kind === kind &&
            vendorKey(c.vendor) === key &&
            (c.projectId === null || c.projectId === s.projectId),
        )
        .sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
      const label = INSURANCE_KIND_LABELS[kind].toLowerCase();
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
      if (st.status === "current") continue;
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
            ? `${s.vendor}'s ${label} certificate expired ${best.expiresOn} (${s.projectName}). Get the renewal before paying them again.`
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
  items: { kind: InsuranceKind; projectName: string | null; expiresOn: string | null }[];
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
  /** This sub's gaps, in subCertificateGaps order (missing, expired, expiring). */
  gaps: SubCertificateGap[];
  /** The worst problem among them. */
  problem: SubGapProblem;
}

/** Phrases listed per sub in the email before the rest are counted. */
export const MAX_SUB_GAP_PHRASES = 4;

/**
 * The gaps grouped one row a sub (names matched as vendorKey does), the subs with a missing
 * certificate first, then expired, then expiring, then by name: the page's "Subs to chase" list.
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
 * expired or expiring. A missing certificate counts only once the company keeps any sub certificate
 * (archived included), the weekly email's rule (cash-digest.ts): a company that types subcontracts
 * for job costing and tracks insurance elsewhere would otherwise see every sub flagged.
 */
export function jobSubCertificateGaps(
  subcontracts: SubcontractInput[],
  certificates: SubCertificateInput[],
  projectId: string,
  today: string,
): SubCertificateGap[] {
  const keeps = certificates.length > 0;
  return subCertificateGaps(
    subcontracts.filter((s) => s.projectId === projectId),
    certificates,
    today,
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
    const days = g.daysLeft ?? 0;
    const when = days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`;
    return `${label} expires ${g.expiresOn}, ${when}`;
  });
  const lapsed = gaps.some((g) => g.problem !== "expiring");
  const ask = lapsed
    ? "Get a current certificate before paying them."
    : "Ask for the renewal before the next payment.";
  return `${vendor}: ${phrases.join("; ")}. ${ask}`;
}
