// Sorts what the checker reports on a received German e-invoice into the three kinds of error the
// BMF letter of 15 October 2025 distinguishes (Rn. 6a, 6b and 35a), so an accountant reading a
// month of a client's files sees first the ones that put the input-VAT deduction at risk:
//
//   "format"       the file is not read as an e-invoice, or a value breaks the syntax: a
//                  "sonstige Rechnung", whatever the error (Rn. 6a)
//   "pflichtangabe" a business-rule error that touches a § 14 Abs. 4 Satz 1 UStG item (names and
//                  addresses, tax number or VAT ID, date, number, quantity and kind, time of
//                  supply, net amount, rate and tax): not a proper invoice (Rn. 6b, 35a)
//   "unbeachtlich" every blocking finding cites only fields outside those items, such as the buyer
//                  reference BT-10, the BMF's own example: no VAT consequence (Rn. 35a)
//   "unklar"       a blocking finding cites no field this table knows: sort it yourself
//   "ok"           no blocking finding
//
// It never upgrades a file: an "ok" says no rule fired, not that the content is right. A wrong
// rate computed through consistently passes every rule and is still not a proper invoice
// (Rn. 35a). The table is our reading of § 14 Abs. 4 UStG mapped to EN 16931 business terms, not
// the BMF's; it covers § 14 Abs. 4 Satz 1 Nr. 1 to 8 only (not § 14a, not Nr. 9 and 10).
//
//   node bmf-fehlerart.mjs rechnung.xml [weitere.xml ...]

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { isBlocking, preflightDocuments } from "./report.mjs";

/** EN 16931 business terms for each § 14 Abs. 4 Satz 1 UStG item, Nr. 1 to 8. */
export const PFLICHTANGABEN = {
  1: { label: "Name und Anschrift von Verkäufer und Käufer", terms: ["BT-27", "BT-35", "BT-37", "BT-38", "BT-40", "BG-5", "BT-44", "BT-50", "BT-52", "BT-53", "BT-55", "BG-8"] },
  2: { label: "Steuernummer oder USt-IdNr. des Verkäufers", terms: ["BT-31", "BT-32"] },
  3: { label: "Ausstellungsdatum", terms: ["BT-2"] },
  4: { label: "Rechnungsnummer", terms: ["BT-1"] },
  5: { label: "Menge und Art der Leistung", terms: ["BT-129", "BT-130", "BT-153"] },
  6: { label: "Zeitpunkt der Leistung", terms: ["BT-72", "BG-14", "BT-73", "BT-74", "BG-26", "BT-134", "BT-135"] },
  7: { label: "Entgelt nach Steuersätzen", terms: ["BT-109", "BT-116", "BT-131"] },
  8: { label: "Steuersatz, Steuerbetrag oder Hinweis auf die Steuerbefreiung", terms: ["BT-110", "BT-117", "BT-118", "BT-119", "BT-120", "BT-121", "BG-23", "BT-151", "BT-152"] },
};

const NR_BY_TERM = new Map(Object.entries(PFLICHTANGABEN).flatMap(([nr, { terms }]) => terms.map((t) => [t, Number(nr)])));

/** Fields for rules whose message names no business term: built-in ids and the official German
 * rules that point at another rule instead of a field. Read from each rule's own check. */
export const RULE_TERMS = {
  "INV-002": ["BT-1"], // invoice number empty
  "INV-003": ["BT-2"], // issue date not a date
  "INV-007": ["BT-129", "BT-153"], // no lines
  "INV-009": ["BT-129"], // line quantity
  "INV-013": ["BT-109"], // net total
  "INV-015": ["BT-110"], // tax total
  "INV-016": ["BT-112"], // gross total
  "INV-017": ["BT-109", "BT-110", "BT-112"], // gross is not net plus tax
  "INV-018": ["BT-110", "BT-152"], // tax total vs line rates
  "INV-038": ["BT-117", "BT-119"], // breakdown tax is not base times rate
  "INV-045": ["BT-84"], // credit transfer without an IBAN
  "XR-001": ["BT-10"], // buyer reference (BR-DE-15)
  "XR-002": ["BT-10"], // Leitweg-ID check digits
  "XR-003": ["BG-16"], // payment instructions (BR-DE-1)
  "XR-004": ["BG-6"], // seller contact (BR-DE-2, -5, -6, -7)
  "XR-005": ["BT-37", "BT-38"], // seller city or post code (BR-DE-3, -4)
  "XR-006": ["BT-52", "BT-53"], // buyer city or post code (BR-DE-8, -9)
  "XR-007": ["BT-3"], // type code (BR-DE-17)
  "XR-008": ["BT-24"], // specification identifier (BR-DE-21)
  "XR-009": ["BT-31", "BT-32"], // neither VAT ID nor tax number (BR-DE-16)
  "XR-015": ["BT-29", "BT-30"], // tax number only, no seller identifier (BR-CO-26)
  // BR-CO-26 asks for BT-29, BT-30 or BT-31. When it fires next to a tax number, § 14 Abs. 4 Nr. 2
  // is met; with neither number BR-DE-16 / XR-009 name the item (pflichtangaben-bench.mjs).
  "BR-CO-26": ["BT-29", "BT-30"],
  "BR-DE-15": ["BT-10"],
  "BR-DE-16": ["BT-31", "BT-32"],
};

const FORMAT_RULES = /^(XML-VALUE-|INV-READ$)/;

/** The business terms a finding is about: its rule's entry above, else every BT-n / BG-n in the
 * message, else none. */
export function termsOf(finding) {
  if (Object.hasOwn(RULE_TERMS, finding.rule)) return RULE_TERMS[finding.rule];
  return [...new Set(String(finding.message || "").match(/\bB[TG]-\d+\b/g) || [])];
}

/** One file's kind from its read error (if any) and its findings (each { rule, message }). */
export function classify({ readError = null, findings = [] } = {}) {
  if (readError) return { kind: "format", items: [], rules: [], reason: String(readError) };
  const blocking = findings.filter(isBlocking);
  const rules = [...new Set(blocking.map((f) => f.rule))].sort();
  if (blocking.some((f) => FORMAT_RULES.test(f.rule))) return { kind: "format", items: [], rules, reason: "Wert verletzt die Syntax" };
  if (!blocking.length) return { kind: "ok", items: [], rules, reason: "" };
  const items = new Set();
  let unknown = false;
  for (const f of blocking) {
    const terms = termsOf(f);
    if (!terms.length) unknown = true;
    for (const t of terms) if (NR_BY_TERM.has(t)) items.add(NR_BY_TERM.get(t));
  }
  const nrs = [...items].sort((a, b) => a - b);
  if (nrs.length) return { kind: "pflichtangabe", items: nrs, rules, reason: nrs.map((n) => `Nr. ${n}`).join(", ") };
  return { kind: unknown ? "unklar" : "unbeachtlich", items: [], rules, reason: "" };
}

/** German wording for each kind, as the page and the CLI print it. */
export const KIND_DE = {
  format: "Formatfehler: sonstige Rechnung",
  pflichtangabe: "Pflichtangabe betroffen: nicht ordnungsmäßig",
  unbeachtlich: "Geschäftsregelfehler ohne Pflichtangabe: unbeachtlich",
  unklar: "nicht eingeordnet: selbst prüfen",
  ok: "keine Regel verletzt",
};

/** Check one file (XML text or PDF bytes) and classify it. `schematron` adds the official rules;
 * `official` says whether they ran (null when not asked for or when the file was not read). */
export async function classifyFile(name, source, { schematron = false, profile } = {}) {
  const isPdf = name.toLowerCase().endsWith(".pdf");
  const out = await preflightDocuments([{ name, source }], { profile: profile ?? (isPdf ? "" : "xrechnung"), schematron });
  if (out.readErrors?.length) return { ...classify({ readError: out.readErrors[0].error }), official: null };
  const report = out.reports[0];
  const official = schematron ? Boolean(report.schematron && report.schematron !== "unavailable") : null;
  return { ...classify({ findings: report.errors }), official };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error("usage: node bmf-fehlerart.mjs rechnung.xml [weitere.xml|.pdf ...]");
    process.exit(2);
  }
  for (const f of files) {
    const bytes = readFileSync(f);
    const source = f.toLowerCase().endsWith(".pdf") ? new Uint8Array(bytes) : bytes.toString("utf8");
    const r = await classifyFile(basename(f), source, { schematron: true });
    console.log(`${basename(f)} | ${Object.hasOwn(KIND_DE, r.kind) ? KIND_DE[r.kind] : r.kind}${r.reason ? ` (${r.reason})` : ""} | ${r.rules.join(", ") || "-"}`);
  }
}
