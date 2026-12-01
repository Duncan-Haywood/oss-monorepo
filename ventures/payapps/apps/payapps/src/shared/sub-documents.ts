// Subcontractors' W-9s and licenses: the papers, other than insurance certificates, a contractor
// collects from its own lower-tier subs before paying them (sub-certificates.ts has the insurance).
// Pure: status is computed on read from the typed dates (sub_documents), nothing looked up.
//
// Why these two:
// - A W-9 gives the contractor the sub's legal name and taxpayer identification number, which it
//   needs to file the sub's Form 1099-NEC at year end; the IRS's instructions for Form W-9 say a
//   payer without a TIN may have to withhold backup withholding from payments. So "no W-9 on file"
//   is worth seeing before the first payment, not in January.
// - A sub's contractor license lapsing mid-job is what a GC's or owner's audit finds, and in many
//   states an unlicensed sub cannot enforce payment, so the work it bills is at risk.
//
// Rules:
// - A W-9 keeps only the date it was signed or received and notes: PayApps never stores the TIN
//   (the same rule as the company's own W-9, company-documents.ts). A W-9 has no expiry and no
//   number; the form refuses both. One active W-9 a sub is enough: a new one replaces the old.
// - A license keeps its name or class, number, the state or board that issued it and an optional
//   expiry date. Status uses the company certificate rule (insurance.ts certificateStatus):
//   expired on and after the expiry day, expiring within INSURANCE_EXPIRING_DAYS before it. No
//   expiry date: on file, never warned about.
// - The check reads the lower-tier subcontracts on open jobs (job_cost_commitments of kind
//   "subcontract", the same input as the insurance check), names matched with vendorKey ("Ace
//   Drywall, Inc." = "Ace Drywall LLC"). Each sub is expected to have a W-9 on file: one row per
//   sub, naming every open job it is on. A license is not required (which trades need one depends
//   on the state and the work), so a sub with none is never flagged; a license on file that has
//   expired or is expiring is. Two licenses with the same state and name are one license renewed:
//   the later expiry decides, so last year's copy left unarchived does not report a lapse.
// - Archived documents never count and are never warned about.
import { certificateStatus } from "./insurance";
import { type SubcontractInput, vendorKey } from "./sub-certificates";

export const SUB_DOCUMENT_KINDS = ["w9", "license"] as const;
export type SubDocumentKind = (typeof SUB_DOCUMENT_KINDS)[number];

export const SUB_DOCUMENT_KIND_LABELS: Record<SubDocumentKind, string> = {
  w9: "W-9",
  license: "Contractor license",
};

export interface SubDocumentInput {
  id: string;
  vendor: string;
  kind: SubDocumentKind;
  /** License name or class ("C-10 Electrical"); null for a W-9. */
  label: string | null;
  /** The state or board that issued a license. */
  jurisdiction: string | null;
  /** YYYY-MM-DD, or null (a W-9, or a license typed without one). */
  expiresOn: string | null;
  archived: boolean;
}

export type SubDocumentStatus = "on_file" | "current" | "expiring" | "expired";

/** A document's status on `today`: a W-9 or a license without an expiry date is "on file". */
export function subDocumentStatus(
  d: Pick<SubDocumentInput, "kind" | "expiresOn">,
  today: string,
): { status: SubDocumentStatus; daysLeft: number | null } {
  if (d.kind === "w9" || !d.expiresOn) return { status: "on_file", daysLeft: null };
  return certificateStatus(d.expiresOn, today);
}

export type SubDocumentProblem = "missing" | "expired" | "expiring";

export interface SubDocumentGap {
  vendor: string;
  kind: SubDocumentKind;
  problem: SubDocumentProblem;
  /** The open jobs this sub has a subcontract on, by name. */
  projectNames: string[];
  /** The license on file (expired or expiring), or null for a missing W-9. */
  documentId: string | null;
  label: string | null;
  expiresOn: string | null;
  daysLeft: number | null;
  message: string;
}

const RANK: Record<SubDocumentProblem, number> = { missing: 0, expired: 1, expiring: 2 };

const licenseKey = (d: SubDocumentInput) =>
  `${(d.jurisdiction ?? "").trim().toLowerCase()}\u0000${(d.label ?? "").trim().toLowerCase()}`;

/** "C-10 Electrical (CA)", "Contractor license (Arizona ROC)" or "Contractor license". */
export function licenseName(d: Pick<SubDocumentInput, "label" | "jurisdiction">): string {
  const name = d.label?.trim() || "Contractor license";
  const where = d.jurisdiction?.trim();
  return where ? `${name} (${where})` : name;
}

/**
 * Each sub with a subcontract on an open job and no W-9 on file, and each license on file for such
 * a sub that has expired or expires within INSURANCE_EXPIRING_DAYS: missing first, then expired,
 * then expiring, then by vendor. One row per sub (and license), however many jobs it is on.
 */
export function subDocumentGaps(
  subcontracts: SubcontractInput[],
  documents: SubDocumentInput[],
  today: string,
): SubDocumentGap[] {
  const active = documents.filter((d) => !d.archived);
  const subs = new Map<string, { vendor: string; jobs: string[] }>();
  for (const s of subcontracts) {
    const key = vendorKey(s.vendor);
    if (!key) continue;
    const job = s.projectName.trim();
    const row = subs.get(key);
    if (!row) subs.set(key, { vendor: s.vendor.trim(), jobs: [job] });
    else if (!row.jobs.includes(job)) row.jobs.push(job);
  }
  const out: SubDocumentGap[] = [];
  for (const [key, { vendor, jobs }] of subs) {
    const projectNames = [...jobs].sort((a, b) => a.localeCompare(b));
    const theirs = active.filter((d) => vendorKey(d.vendor) === key);
    if (!theirs.some((d) => d.kind === "w9")) {
      out.push({
        vendor,
        kind: "w9",
        problem: "missing",
        projectNames,
        documentId: null,
        label: null,
        expiresOn: null,
        daysLeft: null,
        message: `No W-9 from ${vendor} on file (${projectNames.join(", ")}). Get one before the first payment: its tax ID goes on their 1099-NEC.`,
      });
    }
    // The latest expiry of each license (same state and name) decides.
    const latest = new Map<string, SubDocumentInput>();
    for (const d of theirs) {
      if (d.kind !== "license") continue;
      const k = licenseKey(d);
      const held = latest.get(k);
      if (!held) latest.set(k, d);
      else if (held.expiresOn && (!d.expiresOn || d.expiresOn > held.expiresOn)) latest.set(k, d);
    }
    for (const d of latest.values()) {
      if (!d.expiresOn) continue;
      const st = certificateStatus(d.expiresOn, today);
      if (st.status === "current") continue;
      const name = licenseName(d);
      out.push({
        vendor,
        kind: "license",
        problem: st.status,
        projectNames,
        documentId: d.id,
        label: name,
        expiresOn: d.expiresOn,
        daysLeft: st.daysLeft,
        message:
          st.status === "expired"
            ? `${vendor}'s ${name} expired ${d.expiresOn} (${projectNames.join(", ")}). Get a copy of the renewed license before paying them again.`
            : `${vendor}'s ${name} expires ${d.expiresOn}, in ${st.daysLeft} day${st.daysLeft === 1 ? "" : "s"} (${projectNames.join(", ")}).`,
      });
    }
  }
  return out.sort(
    (a, b) =>
      RANK[a.problem] - RANK[b.problem] ||
      a.vendor.localeCompare(b.vendor) ||
      (a.label ?? "").localeCompare(b.label ?? ""),
  );
}

/**
 * The email asking one sub for its W-9 and renewed licenses: plain text the contractor sends from
 * its own email program (PayApps sends nothing). The W-9 line asks for a secure way to send it,
 * since the form carries the sub's tax ID.
 */
export function subDocumentRequestEmail(v: {
  company: string;
  vendor: string;
  gaps: Pick<SubDocumentGap, "kind" | "problem" | "label" | "expiresOn">[];
}): { subject: string; body: string } {
  const lines = v.gaps.map((g) => {
    if (g.kind === "w9") {
      return "- A completed and signed Form W-9 (it carries your tax ID: please send it through a secure upload or portal you trust, or tell us how you would like to deliver it)";
    }
    const was = g.problem === "expired" ? "expired" : "expires";
    return `- A copy of your current ${g.label ?? "contractor license"} (the one we have ${was} ${g.expiresOn})`;
  });
  const onlyW9 = v.gaps.every((g) => g.kind === "w9");
  return {
    subject: onlyW9 ? `W-9 needed: ${v.vendor}` : `Documents needed: ${v.vendor}`,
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
