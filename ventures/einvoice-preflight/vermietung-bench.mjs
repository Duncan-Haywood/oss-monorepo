// E-Rechnung bei Vermietung und Dauerrechnungen: one valid XRechnung (CII) for a commercial lease
// whose landlord has opted to charge VAT (§ 9 UStG), built by the creator, then the ways a
// landlord's or property manager's software writes the rent invoice: a monthly invoice with its
// period, a Dauerrechnung with only a start date, no period and no date of supply, a period that
// ends before it starts, a residential (exempt) line next to the commercial one with and without an
// exemption reason, the lease attached as a PDF, the period only as text in the line name.
// Each file is checked by the preflight's own rules and, when slimdom and fontoxpath are installed,
// by the official EN 16931 and XRechnung Schematron.
// It measures what e-rechnung-vermietung.html says: which of these a validator refuses, warns on,
// or lets through.
//
//   npm i --no-save slimdom fontoxpath   # the official rules (optional)
//   node vermietung-bench.mjs            # prints the table quoted on the page
//
// The landlord, tenant and amounts are invented. An observation about generated files, not a legal
// or tax claim: whether a lease needs an e-invoice at all is a VAT question the page leaves to the
// reader's tax adviser.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { ruleLink } from "./pflichtangaben-bench.mjs";
import { supportingDocument } from "./anhang-bench.mjs";

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};

/** A commercial lease, opted to VAT: net rent and the operating-cost advance, both at 19 %. */
export function rentDraft() {
  return {
    number: "MR-2027-01",
    issue_date: "2026-12-20",
    due_date: "2027-01-03",
    period: { start: "2027-01-01", end: "2027-01-31" },
    currency: "EUR",
    buyer_reference: "Mietvertrag GE-14",
    terms: "Zahlbar bis zum 3. Werktag des Monats",
    seller: {
      name: "Muster Grundbesitz GmbH", street: "Lindenallee 5", postal_code: "50667", city: "Köln", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "miete@grundbesitz.example" },
      contact: { name: "Hausverwaltung", phone: "+49 221 123456", email: "miete@grundbesitz.example" },
    },
    buyer: {
      name: "Praxis am Ring GmbH", street: "Lindenallee 5", postal_code: "50667", city: "Köln", country: "DE",
      endpoint: { scheme: "EM", id: "buchhaltung@praxis.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Nettokaltmiete Gewerbeeinheit EG", quantity: 1, unit: "month", unit_price: 2400, tax_percent: 19 },
      { description: "Nebenkostenvorauszahlung", quantity: 1, unit: "month", unit_price: 350, tax_percent: 19 },
    ],
  };
}

/** The creator's XRechnung (CII) for a draft, or a thrown error if the creator refuses it. */
export function rentXml(d = rentDraft()) {
  const r = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  if (!r.ok) throw new Error(`creator refused the rent invoice: ${JSON.stringify(r.errors)}`);
  return r.xml;
}

const PERIOD_RE = /\s*<ram:BillingSpecifiedPeriod>[\s\S]*?<\/ram:BillingSpecifiedPeriod>/;
/** BG-14 left out entirely. */
export const noPeriod = (xml) => must(xml, xml.replace(PERIOD_RE, ""), "period");
/** BG-14 with only its start date (BT-73), the way a "from January, until further notice" invoice reads. */
export const startOnly = (xml) => must(xml, xml.replace(/\s*<ram:EndDateTime>[\s\S]*?<\/ram:EndDateTime>/, ""), "period end");
/** The end date (BT-74) one month before the start: 2026-12-31 for a period starting 2027-01-01. */
export const endBeforeStart = (xml) =>
  must(xml, xml.replace(/(<ram:EndDateTime>\s*<udt:DateTimeString format="102">)20270131/, "$120261231"), "period end date");

/** BG-24 at the end of the header agreement (the rent invoice has no order reference to follow). */
export const withLease = (xml, doc) =>
  must(xml, xml.replace("</ram:ApplicableHeaderTradeAgreement>", `  ${doc}\n    </ram:ApplicableHeaderTradeAgreement>`), "BG-24");

/** BT-120, the exemption reason, taken out wherever the creator wrote it (the creator itself refuses
 * an exempt line without one, so the bench removes it afterwards, as other software can leave it out). */
export const noReason = (xml) => must(xml, xml.replace(/\s*<ram:ExemptionReason>[^<]*<\/ram:ExemptionReason>/g, ""), "exemption reason");

/** [page label, XML] in the page's order. */
export function variants() {
  const base = rentXml();
  const d = rentDraft;
  const withLines = (lines) => rentXml({ ...d(), lines });
  const [rent, costs] = d().lines;
  const flat = { description: "Miete Wohnung 1. OG", quantity: 1, unit: "month", unit_price: 900, tax_percent: 0, tax_category: "E" };
  return [
    ["Monatsrechnung mit Leistungszeitraum 1.–31. Januar", base],
    ["Dauerrechnung: nur Beginn 1. Januar 2027, kein Ende", startOnly(base)],
    ["Dauerrechnung mit Mietvertrag als PDF-Anhang", withLease(startOnly(base), supportingDocument({ id: "Mietvertrag-GE-14", name: "Mietvertrag Gewerbeeinheit EG", filename: "mietvertrag-ge-14.pdf" }))],
    ["kein Leistungszeitraum, kein Lieferdatum", noPeriod(base)],
    ["Zeitraum nur im Text („Nettokaltmiete Januar 2027“)", noPeriod(rentXml({ ...d(), lines: [{ ...rent, description: "Nettokaltmiete Januar 2027" }, costs] }))],
    ["Ende vor Beginn (31.12.2026 statt 31.01.2027)", endBeforeStart(base)],
    ["Wohnung steuerfrei daneben, mit Grund „§ 4 Nr. 12 a UStG“", withLines([rent, costs, { ...flat, tax_reason: "Steuerfreie Vermietung nach § 4 Nr. 12 a UStG" }])],
    ["Wohnung steuerfrei daneben, ohne Befreiungsgrund", noReason(withLines([rent, costs, { ...flat, tax_reason: "Steuerfreie Vermietung nach § 4 Nr. 12 a UStG" }]))],
  ];
}

const sorted = (findings) => [...new Set(findings.map((f) => f.rule))].sort();

/** For each file: read or not, built-in blocking rules, built-in warnings, and official rules beyond
 * the built-in ones, blocking and notes (null when the official rules cannot run here). */
export async function rentTable() {
  const out = [];
  for (const [label, xml] of variants()) {
    const base = await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung" });
    if (base.readErrors?.length) {
      out.push({ label, read: false, message: String(base.readErrors[0].error), blocking: [], warnings: [], official: null, officialNotes: null });
      continue;
    }
    const errors = base.reports[0].errors;
    const full = (await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung", schematron: true })).reports[0];
    const ran = full.schematron && full.schematron !== "unavailable";
    out.push({
      label,
      read: true,
      blocking: sorted(errors.filter(isBlocking)),
      warnings: sorted(errors.filter((f) => !isBlocking(f))),
      official: ran ? sorted(full.errors.filter(isBlocking)).filter((id) => !errors.some((f) => f.rule === id)) : null,
      officialNotes: ran ? sorted(full.errors.filter((f) => !isBlocking(f))).filter((id) => !errors.some((f) => f.rule === id)) : null,
    });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("file | built-in blocking | built-in warnings | official blocking (beyond built-in) | official notes");
  for (const r of await rentTable()) {
    if (!r.read) { console.log(`${r.label} | not read: ${r.message.slice(0, 160)}`); continue; }
    console.log(`${r.label} | ${r.blocking.join(", ") || "none"} | ${r.warnings.join(", ") || "none"} | ${r.official === null ? "n/a" : r.official.join(", ") || "none"} | ${r.officialNotes === null ? "n/a" : r.officialNotes.join(", ") || "none"}`);
  }
}

/** The built-in column of a row (German). */
export const builtinCell = (r) =>
  [r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : "", r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : ""].filter(Boolean).join("; ") || "keine Meldung";

/** One table row of e-rechnung-vermietung.html for a measured result (German cells). */
export function rowHtml(r, exists) {
  const link = (ids) => ids.map((id) => ruleLink(id, exists)).join(", ");
  const parts = [];
  if (r.official?.length) parts.push(`abgewiesen: ${link(r.official)}`);
  if (r.officialNotes?.length) parts.push(`nur Hinweis: ${link(r.officialNotes)}`);
  const official = r.official === null ? "–" : parts.join("; ") || (r.blocking.length ? "abgewiesen (dieselben Regeln)" : "keine Meldung");
  return `<tr><td>${r.label}</td><td>${builtinCell(r)}</td><td>${official}</td></tr>`;
}
