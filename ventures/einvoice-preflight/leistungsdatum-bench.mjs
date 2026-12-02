// Leistungsdatum in der E-Rechnung: a monthly maintenance invoice (one line, 450.00 euro net,
// 19 % VAT) written by the creator (generate.mjs) as XRechnung (CII) and as ZUGFeRD EN 16931
// (CII), with the date of supply given in each of the ways (and mistakes) seen in practice, and
// each file checked by the preflight. It measures what e-rechnung-leistungsdatum.html says:
// German law asks for the date or period of supply (§ 14 Abs. 4 Nr. 6 UStG), but the
// official rules only check that a period is well formed, and leave a missing date to a
// hint (XRechnung) or to nothing at all (ZUGFeRD).
//
//   node leistungsdatum-bench.mjs          # prints the table quoted on the page
//
// Two checks per file, as in kleinbetrag-bench.mjs:
//   built-in   the preflight's own rules (profile "xrechnung" for the XRechnung file).
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's BT-24. Runs only when slimdom and fontoxpath are installed
//              (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// The creator refuses the broken variants itself (a period ending before it starts, a
// malformed date), so those are made by editing its XML afterwards: the files stand for ones
// written by other software. An observation about generated files, not a legal claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);

/** The example draft turned into a monthly maintenance invoice, with no date of supply yet. */
export function draft(when = {}) {
  const d = JSON.parse(readFileSync(DRAFT, "utf8"));
  d.seller.name = "Muster Gebäudetechnik GmbH";
  d.number = "WA-2026-1031";
  d.issue_date = "2026-11-02";
  d.due_date = "2026-12-02";
  delete d.delivery_date;
  d.lines = [{ description: "Wartung Heizungsanlage, Oktober 2026", quantity: 1, unit: "pieces", unit_price: 450, tax_percent: 19 }];
  return { ...d, ...when };
}

const edit = (re, to) => (xml) => {
  const out = xml.replace(re, to);
  if (out === xml) throw new Error(`nothing changed by ${re}`);
  return out;
};

const DAY = { delivery_date: "2026-10-14" };
const MONTH = { period: { start: "2026-10-01", end: "2026-10-31" } };
const LINE_PERIOD = "<ram:BillingSpecifiedPeriod><ram:StartDateTime><udt:DateTimeString format=\"102\">20261031</udt:DateTimeString></ram:StartDateTime><ram:EndDateTime><udt:DateTimeString format=\"102\">20261001</udt:DateTimeString></ram:EndDateTime></ram:BillingSpecifiedPeriod>";

/** [page label, draft fields, edit of the generated XML or null]. Labels are the page's (German). */
export const VARIANTS = [
  ["Leistungsdatum (BT-72): 14.10.2026", DAY, null],
  ["Leistungszeitraum (BG-14): 01.10. bis 31.10.2026", MONTH, null],
  ["beides: Leistungsdatum und Leistungszeitraum", { ...DAY, ...MONTH }, null],
  ["weder Leistungsdatum noch Leistungszeitraum", {}, null],
  ["nur der Text „Leistungsdatum entspricht Rechnungsdatum“ als Bemerkung (BT-22)", { note: "Leistungsdatum entspricht Rechnungsdatum." }, null],
  ["nur der Beginn des Zeitraums (BT-73), kein Ende", { period: { start: "2026-10-01" } }, null],
  ["Zeitraum endet vor dem Beginn (31.10. bis 01.10.2026)", MONTH,
    (x) => edit(/20261001(<\/udt:DateTimeString>\s*<\/ram:StartDateTime>\s*<ram:EndDateTime>\s*<udt:DateTimeString format="102">)20261031/, "20261031$120261001")(x)],
  ["leerer Zeitraum: das Element ohne Beginn und Ende", MONTH,
    (x) => edit(/<ram:BillingSpecifiedPeriod>[\s\S]*?<\/ram:BillingSpecifiedPeriod>/, "<ram:BillingSpecifiedPeriod></ram:BillingSpecifiedPeriod>")(x)],
  ["Positionszeitraum (BG-26) endet vor dem Beginn", DAY,
    (x) => edit(/(<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>[\s\S]*?<\/ram:ApplicableTradeTax>)/, `$1${LINE_PERIOD}`)(x)],
  ["Leistungsdatum im deutschen Format (14.10.2026 statt 20261014)", DAY,
    (x) => edit(/(<ram:OccurrenceDateTime>\s*<udt:DateTimeString format="102">)20261014/, "$114.10.2026")(x)],
  ["Leistungsdatum nach dem Rechnungsdatum (14.12.2026)", { delivery_date: "2026-12-14" }, null],
];

function split(findings) {
  return {
    blocking: findings.filter(isBlocking).map((f) => f.rule),
    other: findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`),
  };
}

async function check(xml, profile) {
  const builtin = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  const builtinIds = new Set(builtin.errors.map((f) => f.rule));
  return {
    builtin: split(builtin.errors),
    official: ran ? split(withOfficial.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

/** The two generated files for one variant's draft fields, before any edit. */
export function files(when) {
  const d = draft(when);
  const xr = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  const zf = generateInvoice(d, { format: "cii", profile: "en16931" });
  if (!xr.ok || !zf.ok) throw new Error(`the creator refused the draft: ${JSON.stringify(xr.errors || zf.errors)}`);
  return { xrechnung: xr.xml, zugferd: zf.xml };
}

/** For each variant: findings on the XRechnung CII and the ZUGFeRD EN 16931 CII file. */
export async function variantTable() {
  const rows = [];
  for (const [label, when, change] of VARIANTS) {
    const { xrechnung, zugferd } = files(when);
    const fix = change || ((x) => x);
    rows.push({ label, xrechnung: await check(fix(xrechnung), "xrechnung"), zugferd: await check(fix(zugferd), "") });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("variant | XRechnung built-in | XRechnung official | ZUGFeRD built-in | ZUGFeRD official");
  for (const r of await variantTable()) {
    console.log(`${r.label} | ${show(r.xrechnung.builtin)} | ${show(r.xrechnung.official)} | ${show(r.zugferd.builtin)} | ${show(r.zugferd.official)}`);
  }
}
