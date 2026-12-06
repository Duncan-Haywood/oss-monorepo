// Version of the legal documents (Terms, Privacy, Refunds, Acceptable Use). Bump when any of them
// changes in substance: every user is asked to accept the new version on their next visit.
// The documents live in docs/legal/*.md and are bundled by docs/legal/sync-documents.mjs.
// "2026-11-28.2": the Privacy Policy now names Cloudflare Web Analytics (cookieless visit counts the host injects).
// "2026-11-28.3": the weekly email it describes now lists punch list items past their due date.
// "2026-11-29.1": the Privacy Policy covers T&M tickets signed through an emailed link (the signer's
// name and address, and the one email sent on the company's behalf).
// "2026-11-29.2": the signer of a T&M ticket gets a copy of what they signed, and the sender a
// reminder before an unsigned link expires.
// "2026-11-29.3": the signer's copy carries the signed ticket as a PDF (with their drawn signature).
// "2026-11-29.4": the Privacy Policy covers daily reports and T&M tickets kept on the device while
// typed or saved with no signal.
// "2026-11-30.1": the Privacy Policy names which jobs' GCs each company document was sent to.
// "2026-11-30.2": the Privacy Policy covers the insurance certificates a company collects from its
// own subcontractors (the sub's name and email, and what was typed from each certificate).
// "2026-11-30.3": the Privacy Policy covers files kept with a subcontractor's insurance certificate.
// "2026-12-01.1": the Privacy Policy covers the OSHA injury and illness log (employee names and the
// injuries or illnesses a company enters, readable by its editors only).
// "2026-12-01.2": the Privacy Policy covers the company's mailing address and telephone
// (Company details).
// "2026-12-01.3": the company's mailing address and telephone are also printed on the pay
// application summary and change order requests, and fill a new sworn statement.
// "2026-12-01.4": the Privacy Policy covers the OSHA 301 incident report a company may keep for a
// case (the employee's address, date of birth, date hired and sex, and the treatment details).
// "2026-12-01.5": the mailing address and telephone are also printed on proposals, RFIs, submittal
// and close-out transmittals, daily reports and T&M tickets.
// "2026-12-04.1": the Privacy Policy covers the W-9s and licenses a company records for its own
// subcontractors (never a W-9's taxpayer identification number).
// "2026-12-06.1": the Privacy Policy covers files kept with a subcontractor's W-9 or license record
// (a signed W-9, which shows the sub's taxpayer identification number, only by the company's choice).
// "2026-12-06.2": the company's telephone is also printed as the executive's phone on the OSHA 300A.
export const POLICY_VERSION = "2026-12-06.2";

export const LEGAL_DOC_KEYS = ["terms", "privacy", "refunds", "acceptable-use"] as const;
export type LegalDocKey = (typeof LEGAL_DOC_KEYS)[number];

export const LEGAL_DOC_TITLES: Record<LegalDocKey, string> = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
  refunds: "Refund Policy",
  "acceptable-use": "Acceptable Use Policy",
};

export const isLegalDocKey = (k: string): k is LegalDocKey =>
  (LEGAL_DOC_KEYS as readonly string[]).includes(k);

/** GET /api/legal list item. */
export interface LegalDocSummary {
  key: LegalDocKey;
  title: string;
  version: string;
  updatedAt: string;
}

/** GET /api/legal/:key */
export interface LegalDocDto extends LegalDocSummary {
  markdown: string;
}

/** Part of GET /api/me: whether this user has accepted the current policy version. */
export interface LegalStatusDto {
  version: string;
  acceptedAt: string | null;
}
