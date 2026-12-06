// Subcontractors' W-9s and licenses: the compliance papers other than insurance that a contractor
// collects from its own lower-tier subs (insurance certificates are sub-certificates.ts). Pure:
// status is computed on read from the typed dates (sub_documents), nothing looked up or verified.
//
// Why a contractor keeps them:
// - The W-9 gives the payer the sub's taxpayer identification number for the year-end 1099-NEC.
//   A payee who never furnishes one can leave the payer obliged to backup withhold from payments
//   (26 U.S.C. 3406; irs.gov could not be reached from the session that wrote this, so the page
//   says "may" and no rate). So a sub on an open job with no W-9 on file is worth seeing before
//   that sub is paid.
// - A contractor's license: many states require one for the trade and the job size, and a GC's
//   subcontract or prequalification usually asks the company to use licensed subs. Which trades and
//   states require one varies too much to assume, so a license is never reported missing: only a
//   license the company typed and that has expired or is about to.
//
// Rules:
// - Status is the company documents' rule (company-documents.ts documentStatus): no expiry date is
//   "no_expiry" and never warned about; expired on and after the expiry day; expiring within
//   COMPANY_DOCUMENT_EXPIRING_DAYS before it; else current.
// - A W-9 keeps no number: its number is the sub's EIN or SSN, which PayApps does not store. The
//   schema refuses one. A W-9 has no expiry; a new one is asked for when the sub's name, entity or
//   TIN changes (the notes say so), which the contractor records by archiving the old one.
// - Every vendor of a lower-tier subcontract on an open job is expected to have an active W-9 on
//   file, matched by name as vendorKey matches it ("Ace Drywall, Inc." = "Ace Drywall LLC").
// - Licenses (and business licenses, and "other" papers with an expiry) are grouped per vendor,
//   kind, label and state: the newest active one in force decides, so a renewal on file quiets the
//   lapsed one. A renewal that starts after today does not cover today.
// - Archived documents never count and are never warned about.
// PayApps reads only what the user typed. It does not check a license with the state board, nor a
// TIN with the IRS, and the page says so.
import { documentStatus } from "./company-documents";
import { vendorKey } from "./sub-certificates";

export const SUB_DOCUMENT_KINDS = [
  "w9",
  "contractor_license",
  "business_license",
  "other",
] as const;
export type SubDocumentKind = (typeof SUB_DOCUMENT_KINDS)[number];

export const SUB_DOCUMENT_KIND_LABELS: Record<SubDocumentKind, string> = {
  w9: "W-9",
  contractor_license: "Contractor's license",
  business_license: "Business license",
  other: "Other",
};

export interface SubDocumentInput {
  id: string;
  vendor: string;
  kind: SubDocumentKind;
  /** The user's own name for it ("Other", or the trade a license is for). */
  label: string | null;
  /** The state (or city, county) a license is for. */
  jurisdiction: string | null;
  /** YYYY-MM-DD the license took effect or the W-9 was signed, or null when not typed. */
  effectiveOn: string | null;
  /** YYYY-MM-DD, or null when it does not expire (a W-9 never does). */
  expiresOn: string | null;
  archived: boolean;
}

export interface SubDocumentSubcontract {
  projectId: string;
  projectName: string;
  vendor: string;
}

export type SubDocumentProblem = "missing" | "expired" | "expiring";

export interface SubDocumentGap {
  vendor: string;
  kind: SubDocumentKind;
  /** The document's own name for the message ("CA contractor's license"). */
  name: string;
  problem: SubDocumentProblem;
  /** The document on file that lapsed, or null for a missing W-9. */
  documentId: string | null;
  expiresOn: string | null;
  daysLeft: number | null;
  /** The open jobs the vendor has a subcontract on, by name. */
  jobs: string[];
  message: string;
}

const PROBLEM_RANK: Record<SubDocumentProblem, number> = { missing: 0, expired: 1, expiring: 2 };

/** "CA contractor's license (C-10)", "W-9", "Business license". */
export function subDocumentName(
  d: Pick<SubDocumentInput, "kind" | "label" | "jurisdiction">,
): string {
  const base = d.kind === "other" && d.label ? d.label.trim() : SUB_DOCUMENT_KIND_LABELS[d.kind];
  if (d.kind === "w9") return base;
  const where = d.jurisdiction?.trim();
  const named = where ? `${where} ${base.charAt(0).toLowerCase()}${base.slice(1)}` : base;
  return d.kind !== "other" && d.label?.trim() ? `${named} (${d.label.trim()})` : named;
}

const norm = (v: string | null) => (v ?? "").trim().toLowerCase();

/**
 * Each sub on an open job with no active W-9 on file, or with a license (or other dated paper) on
 * file that has expired or expires within the window: missing first, then expired, then expiring,
 * then by vendor. One row per vendor and document, naming every open job the vendor works on.
 */
export function subDocumentGaps(
  subcontracts: SubDocumentSubcontract[],
  documents: SubDocumentInput[],
  today: string,
): SubDocumentGap[] {
  const vendors = new Map<string, { vendor: string; jobs: string[] }>();
  for (const s of subcontracts) {
    const key = vendorKey(s.vendor);
    if (!key) continue;
    const row = vendors.get(key) ?? { vendor: s.vendor.trim(), jobs: [] };
    const job = s.projectName.trim();
    if (!row.jobs.includes(job)) row.jobs.push(job);
    vendors.set(key, row);
  }
  const active = documents.filter((d) => !d.archived);
  const out: SubDocumentGap[] = [];
  for (const [key, { vendor, jobs }] of vendors) {
    const theirs = active.filter((d) => vendorKey(d.vendor) === key);
    const where = jobs.join(", ");
    if (!theirs.some((d) => d.kind === "w9")) {
      out.push({
        vendor,
        kind: "w9",
        name: "W-9",
        problem: "missing",
        documentId: null,
        expiresOn: null,
        daysLeft: null,
        jobs,
        message: `No W-9 from ${vendor} on file (${where}).`,
      });
    }
    // Dated papers, one group per kind, label and state: the newest in force decides.
    const groups = new Map<string, SubDocumentInput[]>();
    for (const d of theirs) {
      if (d.kind === "w9") continue;
      const g = `${d.kind}\u0000${norm(d.label)}\u0000${norm(d.jurisdiction)}`;
      groups.set(g, [...(groups.get(g) ?? []), d]);
    }
    for (const docs of groups.values()) {
      const started = docs.filter((d) => !d.effectiveOn || d.effectiveOn <= today);
      // No expiry outranks any date: a license that never lapses leaves nothing to chase.
      if (started.some((d) => !d.expiresOn)) continue;
      const best = started.sort((a, b) =>
        (b.expiresOn as string).localeCompare(a.expiresOn as string),
      )[0];
      if (!best) continue;
      const st = documentStatus(best.expiresOn, today);
      if (st.status !== "expired" && st.status !== "expiring") continue;
      const upcoming = docs
        .filter((d) => d.effectiveOn && d.effectiveOn > today)
        .sort((a, b) => (a.effectiveOn as string).localeCompare(b.effectiveOn as string))[0];
      // An expiring license whose renewal is on file and starts by the expiry day is quiet.
      if (
        st.status === "expiring" &&
        upcoming &&
        (upcoming.effectiveOn as string) <= (best.expiresOn as string)
      )
        continue;
      const name = subDocumentName(best);
      const days = st.daysLeft ?? 0;
      out.push({
        vendor,
        kind: best.kind,
        name,
        problem: st.status,
        documentId: best.id,
        expiresOn: best.expiresOn,
        daysLeft: st.daysLeft,
        jobs,
        message:
          st.status === "expired"
            ? `${vendor}'s ${inSentence(name, best.kind)} expired ${best.expiresOn} (${where}).${upcoming ? ` The renewal on file starts ${upcoming.effectiveOn}.` : ""}`
            : `${vendor}'s ${inSentence(name, best.kind)} expires ${best.expiresOn}, in ${days} day${days === 1 ? "" : "s"} (${where}).`,
      });
    }
  }
  return out.sort(
    (a, b) =>
      PROBLEM_RANK[a.problem] - PROBLEM_RANK[b.problem] ||
      a.vendor.localeCompare(b.vendor) ||
      a.name.localeCompare(b.name),
  );
}

function inSentence(name: string, kind: SubDocumentKind): string {
  // The kind's own label ("Contractor's license") is lowered mid-sentence; a state or city leading
  // the name ("CA", "Mesa") keeps its capital, as does "W-9". An "other" paper's name is the user's
  // own, lowered only when it reads as a capitalised word ("Prequalification letter", not "OSHA").
  if (kind === "w9") return name;
  const lower = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  if (kind === "other") return /^[A-Z][a-z]/.test(name) ? lower : name;
  return name.startsWith(SUB_DOCUMENT_KIND_LABELS[kind]) ? lower : name;
}

/**
 * One job's sub document gaps, for its cost page: the subcontracts on that job. A missing W-9 counts
 * only once the company keeps any sub document (archived included), as a missing certificate counts
 * only once it keeps any certificate: a company that keeps W-9s elsewhere would otherwise see every
 * sub flagged.
 */
export function jobSubDocumentGaps(
  subcontracts: SubDocumentSubcontract[],
  documents: SubDocumentInput[],
  projectId: string,
  today: string,
): SubDocumentGap[] {
  const keeps = documents.length > 0;
  const job = subcontracts.filter((s) => s.projectId === projectId);
  return subDocumentGaps(job, documents, today).filter((g) => g.problem !== "missing" || keeps);
}

/** The gaps of one vendor, by name as vendorKey matches it. Empty for a blank name. */
export function subDocumentGapsForVendor(gaps: SubDocumentGap[], vendor: string): SubDocumentGap[] {
  const key = vendorKey(vendor);
  if (!key) return [];
  return gaps.filter((g) => vendorKey(g.vendor) === key);
}

/**
 * The note shown before a cost is entered against a sub with a gap: "Ace Drywall: no W-9 on file;
 * CA contractor's license expired 2026-11-20. Get them before paying." Null when there is none.
 */
export function subDocumentWarningText(gaps: SubDocumentGap[]): string | null {
  if (gaps.length === 0) return null;
  const vendor = (gaps[0]?.vendor ?? "").trim();
  const phrases = gaps.map((g) => {
    if (g.problem === "missing") return "no W-9 on file";
    if (g.problem === "expired") return `${g.name} expired ${g.expiresOn}`;
    const days = g.daysLeft ?? 0;
    const when = days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`;
    return `${g.name} expires ${g.expiresOn}, ${when}`;
  });
  const missingW9 = gaps.some((g) => g.problem === "missing");
  const expired = gaps.some((g) => g.problem === "expired");
  const ask = missingW9
    ? expired
      ? "Get a signed W-9 and the current license before paying them."
      : "Get a signed W-9 before paying them: without one you may have to backup withhold."
    : expired
      ? "Ask for the current license before paying them."
      : "Ask for the renewal before the next payment.";
  return `${vendor}: ${phrases.join("; ")}. ${ask}`;
}

/**
 * The email asking a sub for its W-9 and current licenses: plain text the contractor sends from its
 * own email program (PayApps sends nothing). The W-9 line asks for a secure way to send it, since a
 * signed W-9 carries the sub's taxpayer identification number.
 */
export function subDocumentRequestEmail(v: {
  company: string;
  vendor: string;
  gaps: Pick<SubDocumentGap, "kind" | "name" | "problem" | "expiresOn">[];
}): { subject: string; body: string } {
  const w9 = v.gaps.some((g) => g.kind === "w9");
  const lines = v.gaps.map((g) =>
    g.kind === "w9"
      ? "- A signed Form W-9 (current revision). It shows your taxpayer identification number, so please send it through a secure upload or by mail rather than as a plain email attachment."
      : `- A copy of your current ${inSentence(g.name, g.kind)}${g.expiresOn ? ` (the one we have ${g.problem === "expired" ? "expired" : "expires"} ${g.expiresOn})` : ""}`,
  );
  const what = w9 && v.gaps.length === 1 ? "W-9" : w9 ? "W-9 and license" : "License";
  return {
    subject: `${what} needed: ${v.vendor}`,
    body: [
      `Hello ${v.vendor},`,
      "",
      "Before we can process your next payment we need:",
      ...lines,
      "",
      "Thank you,",
      v.company,
    ].join("\n"),
  };
}

/** One sub's W-9 and license gaps, as the weekly email lists them. */
export interface SubDocumentsToChase {
  vendor: string;
  /** This sub's gaps, in subDocumentGaps order (missing, expired, expiring). */
  gaps: SubDocumentGap[];
  /** The worst problem among them. */
  problem: SubDocumentProblem;
  /** The open jobs the sub has a subcontract on. */
  jobs: string[];
}

/** Phrases listed per sub in the email before the rest are counted (the certificates' cap). */
export const MAX_SUB_DOCUMENT_PHRASES = 4;

/**
 * The gaps grouped one row a sub (names matched as vendorKey does), the subs with a missing W-9
 * first, then an expired license, then one expiring, then by name. subDocumentGaps already gives
 * one row per vendor and document, so grouping only gathers a vendor's rows together.
 */
export function subDocumentsToChase(gaps: SubDocumentGap[]): SubDocumentsToChase[] {
  const byVendor = new Map<string, SubDocumentsToChase>();
  for (const g of gaps) {
    const key = vendorKey(g.vendor);
    if (!key) continue;
    const row = byVendor.get(key);
    if (!row) {
      byVendor.set(key, {
        vendor: g.vendor.trim(),
        gaps: [g],
        problem: g.problem,
        jobs: [...g.jobs],
      });
      continue;
    }
    row.gaps.push(g);
    if (PROBLEM_RANK[g.problem] < PROBLEM_RANK[row.problem]) row.problem = g.problem;
    for (const j of g.jobs) if (!row.jobs.includes(j)) row.jobs.push(j);
  }
  for (const row of byVendor.values())
    row.gaps.sort(
      (a, b) => PROBLEM_RANK[a.problem] - PROBLEM_RANK[b.problem] || a.name.localeCompare(b.name),
    );
  return [...byVendor.values()].sort(
    (a, b) => PROBLEM_RANK[a.problem] - PROBLEM_RANK[b.problem] || a.vendor.localeCompare(b.vendor),
  );
}

/**
 * "Ace Drywall: no W-9 on file; CA contractor's license expired 2026-11-20 (Mesa Clinic, Oak
 * Ave)." At most MAX_SUB_DOCUMENT_PHRASES phrases a sub, then "and N more"; the sub's open jobs once
 * at the end, since every phrase is about the same sub on the same jobs.
 */
export function subDocumentsToChaseText(s: SubDocumentsToChase): string {
  const all = s.gaps.map((g) => {
    if (g.problem === "missing") return "no W-9 on file";
    if (g.problem === "expired") return `${inSentence(g.name, g.kind)} expired ${g.expiresOn}`;
    const days = g.daysLeft ?? 0;
    const when = days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`;
    return `${inSentence(g.name, g.kind)} expires ${g.expiresOn}, ${when}`;
  });
  const shown = all.slice(0, MAX_SUB_DOCUMENT_PHRASES);
  const rest = all.length - shown.length;
  const more = rest > 0 ? `; and ${rest} more` : "";
  const where = s.jobs.length ? ` (${s.jobs.join(", ")})` : "";
  return `${s.vendor.trim()}: ${shown.join("; ")}${more}${where}.`;
}

/**
 * The multipart field a sub's W-9 file upload must carry, set to "yes" (the same field the company's
 * own W-9 uses): the signed form shows the sub's taxpayer identification number, which PayApps keeps
 * only by the contractor's choice. The typed record never holds the number either way.
 */
export const SUB_W9_FILE_CONSENT_FIELD = "keepTaxId";

/** Why a file cannot be kept with a sub document of this kind, or null. */
export function subDocumentFileProblem(
  kind: SubDocumentKind,
  consent: string | null,
): string | null {
  if (kind === "w9" && consent !== "yes") {
    return (
      "A signed W-9 shows the subcontractor's taxpayer identification number. To keep the file, " +
      `confirm that PayApps may store it (send ${SUB_W9_FILE_CONSENT_FIELD}=yes)`
    );
  }
  return null;
}
