// The "send the renewal" email for a company document (company documents, part 4): one draft a GC
// holding a contractor's license, W-9, bonding letter or other document, from the document as typed on
// the documents page (src/shared/company-documents.ts). The insurance page's "Email GCs" does the same
// for certificates (insurance-renewal-email.ts), and both address each GC the same way (gcRecipients).
// Pure and offline: no LLM, nothing sent. The contractor reads it, edits it, attaches the file and sends
// it from their own mail program. Every fact in it is one the documents page already shows (the
// document's name, classification, number, issuer and dates, the jobs) and nothing is invented: no
// claim that a file is attached, no claim that a license is in good standing with its board (PayApps
// never checks), no view on what the subcontract requires.
//
// Which draft:
// - "renewal": an older document of the same kind and place had holders (archived, or still active with
//   an earlier expiry date): says it was renewed (a W-9: that there is an updated one), names the old
//   expiry date when there is one, and asks the GC to replace its copy for each of its jobs.
// - "current": no older document: asks the GC to keep this one on file for its jobs.
// A document that is archived or itself expired gets no draft: the renewal has to arrive first.
//
// A W-9 keeps no number (its number is the taxpayer identification number, which PayApps never
// stores), so its draft names none. The signed form shows that number, so the page reminds the
// contractor to send it the way the GC asks for tax forms.

import {
  COMPANY_DOCUMENT_ISSUER_LABELS,
  COMPANY_DOCUMENT_NUMBER_LABELS,
  type CompanyDocumentKind,
  documentName,
} from "./company-documents";
import type { CertificateHolder } from "./insurance";
import { gcRecipients, type RenewalEmail, type RenewalEmailJob } from "./insurance-renewal-email";

export interface RenewalEmailDocument {
  id: string;
  kind: CompanyDocumentKind;
  label: string | null;
  issuer: string | null;
  jurisdiction: string | null;
  classification: string | null;
  number: string | null;
  effectiveOn: string | null;
  expiresOn: string | null;
  archived: boolean;
  holders: CertificateHolder[];
}

const place = (j: string | null) => (j ?? "").trim().toLowerCase();

/** `a` is older than `b`: archived, or it expires first (a dated one before an undated renewal). */
function olderThan(
  a: Pick<RenewalEmailDocument, "archived" | "expiresOn">,
  b: Pick<RenewalEmailDocument, "expiresOn">,
): boolean {
  if (a.archived) return true;
  if (a.expiresOn === null) return false;
  return b.expiresOn === null || a.expiresOn < b.expiresOn;
}

/**
 * The document this one renews: the same kind and place (jurisdiction, ignoring case), with at least
 * one holder, and older (archived, or active with an earlier expiry date); the latest expiry first,
 * undated last. Null for an archived document.
 */
export function documentRenewed<D extends RenewalEmailDocument>(doc: D, all: D[]): D | null {
  if (doc.archived) return null;
  return (
    all
      .filter(
        (x) =>
          x.id !== doc.id &&
          x.kind === doc.kind &&
          place(x.jurisdiction) === place(doc.jurisdiction) &&
          x.holders.length > 0 &&
          olderThan(x, doc),
      )
      .sort((a, b) => (b.expiresOn ?? "").localeCompare(a.expiresOn ?? ""))[0] ?? null
  );
}

/** Whether a draft can be made today: active, not expired, and someone holds it or the one it renews. */
export function canEmailDocument<D extends RenewalEmailDocument>(
  doc: D,
  all: D[],
  today: string,
): boolean {
  if (doc.archived || (doc.expiresOn !== null && doc.expiresOn <= today)) return false;
  return doc.holders.length > 0 || documentRenewed(doc, all) !== null;
}

/** The lines the draft states, each copied from what was typed. */
function factLines(d: RenewalEmailDocument): string[] {
  const numberLabel = COMPANY_DOCUMENT_NUMBER_LABELS[d.kind];
  const issuerLabel = COMPANY_DOCUMENT_ISSUER_LABELS[d.kind].replace(/ \(.*\)$/, "");
  return [
    `Document: ${documentName(d)}`,
    d.classification ? `Classification: ${d.classification}` : null,
    // A W-9 has no number label: its number would be the tax ID, which is never stored or written.
    numberLabel && d.number ? `${numberLabel.replace(/ \(.*\)$/, "")}: ${d.number}` : null,
    d.issuer && d.kind !== "w9" ? `${issuerLabel}: ${d.issuer}` : null,
    d.effectiveOn ? `${d.kind === "w9" ? "Signed" : "Dated"}: ${d.effectiveOn}` : null,
    d.expiresOn ? `Expires: ${d.expiresOn}` : d.kind === "w9" ? null : "No expiry date",
  ].filter((x): x is string => Boolean(x));
}

/**
 * One draft for each GC holding `doc` (or, when nobody is recorded as holding it yet, each GC holding
 * the document it renews), by GC name. Empty when the document is archived or expired on `today`, or
 * nobody holds either. Same shape as the insurance drafts, so the page shows them the same way.
 */
export function documentRenewalEmails(
  doc: RenewalEmailDocument,
  all: RenewalEmailDocument[],
  jobs: RenewalEmailJob[],
  from: { name: string; company: string },
  today: string,
): RenewalEmail[] {
  if (!canEmailDocument(doc, all, today)) return [];
  const previous = documentRenewed(doc, all);
  const holders = doc.holders.length > 0 ? doc.holders : (previous?.holders ?? []);
  if (holders.length === 0) return [];
  const kind = previous ? "renewal" : "current";
  const name = documentName(doc);
  const company = from.company.trim() || "[your company]";
  const signer = from.name.trim() || "[your name]";
  const facts = factLines(doc);
  const w9 = doc.kind === "w9";

  return gcRecipients(holders, jobs).map((g) => {
    const jobsWord = g.gcJobs.length === 1 ? "this job" : "these jobs";
    const until = doc.expiresOn ? `, to ${doc.expiresOn}` : "";
    const subject =
      kind === "renewal"
        ? w9
          ? `Updated W-9: ${company}`
          : `Renewed ${name}: ${company}${until}`
        : `${name}: ${company}${until}`;
    let opening: string;
    if (kind === "renewal" && previous) {
      const old = previous.expiresOn
        ? ` The copy you hold for us ${previous.expiresOn <= today ? "expired" : "expires"} ${previous.expiresOn}.`
        : "";
      opening = w9
        ? `We have an updated W-9. Please replace the one you hold for us with the new form for ${jobsWord}:`
        : `Our ${name} has been renewed.${old} Please replace your copy with the renewed one for ${jobsWord}:`;
    } else {
      opening = `Please keep our current ${name} on file for ${jobsWord}:`;
    }
    const body = [
      g.greeting,
      "",
      opening,
      ...g.jobLines,
      "",
      ...facts,
      "",
      w9
        ? "If you would rather receive tax forms another way (a secure upload or your vendor portal), let me know."
        : "If you need anything else for your subcontractor file, let me know.",
      "",
      "Thank you,",
      signer,
      company,
    ].join("\n");
    return {
      kind,
      gcName: g.gcName,
      projectIds: g.projectIds,
      to: g.to,
      addresses: g.addresses,
      subject,
      body,
    };
  });
}

/** One renewed document in a GC's combined draft, and the jobs of that GC still waiting for it. */
export interface BatchRenewalDocument {
  id: string;
  name: string;
  /** The GC's jobs that held the older document and are not yet recorded on this one. */
  projectIds: string[];
}

/** One GC's combined draft: every renewed document it still needs, in one email. */
export interface BatchRenewalEmail extends RenewalEmail {
  documents: BatchRenewalDocument[];
}

/**
 * The renewals still to send, one draft a GC (company documents, part 5). A document counts when it is
 * active and not expired, it renews an older one (documentRenewed) and some job that held the older one
 * is not yet recorded as holding it. Each GC gets one email naming every such document, each with its
 * facts and the GC's jobs waiting for it, so a contractor who renews a license, a bonding letter and a
 * W-9 together sends each GC one message. "Record as sent" then adds those jobs to each document's
 * holders (holdersAfterSend), and the GC drops off the list. Ordered by GC name, documents by name.
 */
export function pendingRenewalEmails(
  all: RenewalEmailDocument[],
  jobs: RenewalEmailJob[],
  from: { name: string; company: string },
  today: string,
): BatchRenewalEmail[] {
  const company = from.company.trim() || "[your company]";
  const signer = from.name.trim() || "[your name]";
  // gc key -> its documents, each with the older copy and the holders still waiting.
  const byGc = new Map<
    string,
    {
      doc: RenewalEmailDocument;
      previous: RenewalEmailDocument;
      waiting: CertificateHolder[];
    }[]
  >();
  for (const doc of all) {
    if (!canEmailDocument(doc, all, today)) continue;
    const previous = documentRenewed(doc, all);
    if (!previous) continue;
    const have = new Set(doc.holders.map((x) => x.projectId));
    const waiting = previous.holders.filter((x) => !have.has(x.projectId));
    for (const x of waiting) {
      const key = x.gcName.trim().toLowerCase();
      const list = byGc.get(key) ?? [];
      let entry = list.find((e) => e.doc.id === doc.id);
      if (!entry) {
        entry = { doc, previous, waiting: [] };
        list.push(entry);
      }
      entry.waiting.push(x);
      byGc.set(key, list);
    }
  }

  const out: BatchRenewalEmail[] = [];
  for (const entries of byGc.values()) {
    const g = gcRecipients(
      entries.flatMap((e) => e.waiting),
      jobs,
    )[0];
    if (!g) continue;
    const sorted = [...entries].sort((a, b) =>
      documentName(a.doc).localeCompare(documentName(b.doc)),
    );
    const blocks = sorted.flatMap((e) => {
      const old = e.previous.expiresOn
        ? [
            `The copy you hold ${e.previous.expiresOn <= today ? "expired" : "expires"} ${e.previous.expiresOn}.`,
          ]
        : [];
      const jobLines = gcRecipients(e.waiting, jobs)[0]?.jobLines ?? [];
      return [...factLines(e.doc), ...old, "For:", ...jobLines, ""];
    });
    const names = sorted.map((e) => documentName(e.doc));
    const only = sorted.length === 1 ? sorted[0] : undefined;
    const w9 = sorted.some((e) => e.doc.kind === "w9");
    const subject = only
      ? only.doc.kind === "w9"
        ? `Updated W-9: ${company}`
        : `Renewed ${names[0]}: ${company}${only.doc.expiresOn ? `, to ${only.doc.expiresOn}` : ""}`
      : `Renewed documents: ${company} (${names.join(", ")})`;
    const opening = only
      ? only.doc.kind === "w9"
        ? "We have an updated W-9. Please replace the one you hold for us with the new form:"
        : `Our ${names[0]} has been renewed. Please replace your copy with the renewed one:`
      : `We have renewed ${sorted.length} of the documents you hold for us. Please replace your copies with the ones below:`;
    const body = [
      g.greeting,
      "",
      opening,
      "",
      ...blocks,
      w9
        ? "If you would rather receive tax forms another way (a secure upload or your vendor portal), let me know."
        : "If you need anything else for your subcontractor file, let me know.",
      "",
      "Thank you,",
      signer,
      company,
    ].join("\n");
    out.push({
      kind: "renewal",
      gcName: g.gcName,
      projectIds: g.projectIds,
      to: g.to,
      addresses: g.addresses,
      subject,
      body,
      documents: sorted.map((e) => ({
        id: e.doc.id,
        name: documentName(e.doc),
        projectIds: [...new Set(e.waiting.map((x) => x.projectId))],
      })),
    });
  }
  return out.sort((a, b) => a.gcName.localeCompare(b.gcName));
}
