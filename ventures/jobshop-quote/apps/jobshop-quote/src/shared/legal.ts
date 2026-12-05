// Version of the legal documents (Terms, Privacy, Refunds, Acceptable Use). Bump when any of them
// changes in substance: every user is asked to accept the new version on their next visit.
// The documents live in docs/legal/*.md and are bundled by docs/legal/sync-documents.mjs.
// Same shape as apps/payapps/src/shared/legal.ts.
// "2026-11-28.1": the Privacy Policy now names Cloudflare Web Analytics (cookieless visit counts the host injects).
// "2026-11-28.2": the Privacy Policy says which of our pages a new account came from is kept (signup-source).
// "2026-11-28.3": the Terms name the packing slip and certificate of conformance, and say the shop signs the certificate.
// "2026-11-30.1": the Privacy Policy names the operations done that estimators record on a won job.
// "2026-12-01.1": the Privacy Policy names the time clocked on each operation of a won job.
export const POLICY_VERSION = "2026-12-01.1";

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
