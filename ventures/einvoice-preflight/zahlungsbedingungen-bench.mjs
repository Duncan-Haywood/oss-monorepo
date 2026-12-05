// Zahlungsbedingungen und Fälligkeitsdatum in der E-Rechnung: a craft invoice (one line, 1,200.00
// euro net, 19 % VAT) written by the creator (generate.mjs) as XRechnung (CII) and as ZUGFeRD
// EN 16931 (CII), with the due date (BT-9) and the payment terms (BT-20) given in each of the ways
// (and mistakes) seen in practice, and each file checked by the preflight. It measures what
// e-rechnung-zahlungsbedingungen.html says: EN 16931 asks for a due date or payment terms
// whenever an amount is still due (BR-CO-25), and checks little else about them.
//
//   node zahlungsbedingungen-bench.mjs          # prints the table quoted on the page
//
// Two checks per file, as in leistungsdatum-bench.mjs:
//   built-in   the preflight's own rules (profile "xrechnung" for the XRechnung file).
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's BT-24. Runs only when slimdom and fontoxpath are installed
//              (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// The creator refuses a malformed due date itself, so that variant is made by editing its XML
// afterwards: the file stands for one written by other software. An observation about
// generated files, not a legal claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);

/** The example draft turned into a craft invoice, with neither due date nor payment terms yet. */
export function draft(when = {}) {
  const d = JSON.parse(readFileSync(DRAFT, "utf8"));
  d.seller.name = "Muster Haustechnik GmbH";
  d.number = "RE-2026-1187";
  d.issue_date = "2026-11-02";
  delete d.due_date;
  delete d.terms;
  d.lines = [{ description: "Austausch Heizungspumpe inkl. Montage", quantity: 1, unit: "pieces", unit_price: 1200, tax_percent: 19 }];
  return { ...d, ...when };
}

const edit = (re, to) => (xml) => {
  const out = xml.replace(re, to);
  if (out === xml) throw new Error(`nothing changed by ${re}`);
  return out;
};

const DUE = { due_date: "2026-12-02" };
const TERMS = { terms: "Zahlbar innerhalb von 30 Tagen ohne Abzug." };
const GROSS = 1428; // 1,200.00 net + 19 % VAT

/** [page label, draft fields, edit of the generated XML or null]. Labels are the page's (German). */
export const VARIANTS = [
  ["Fälligkeitsdatum (BT-9) und Zahlungsbedingungen (BT-20)", { ...DUE, ...TERMS }, null],
  ["nur Fälligkeitsdatum (BT-9): 02.12.2026", DUE, null],
  ["nur Zahlungsbedingungen (BT-20): „Zahlbar innerhalb von 30 Tagen ohne Abzug.“", TERMS, null],
  ["weder Fälligkeitsdatum noch Zahlungsbedingungen", {}, null],
  ["weder noch, Zahlungsziel nur als Bemerkung (BT-22)", { note: "Zahlbar bis 02.12.2026." }, null],
  ["weder noch, aber schon vollständig bezahlt (BT-113 = Bruttobetrag)", { prepaid: GROSS }, null],
  ["„sofort fällig“ als Zahlungsbedingung, kein Datum", { terms: "Zahlbar sofort ohne Abzug." }, null],
  ["Fälligkeitsdatum vor dem Rechnungsdatum (01.10.2026)", { due_date: "2026-10-01" }, null],
  ["Fälligkeitsdatum im deutschen Format (02.12.2026 statt 20261202)", DUE,
    (x) => edit(/(<ram:DueDateDateTime>\s*<udt:DateTimeString format="102">)20261202/, "$102.12.2026")(x)],
  ["leere Zahlungsbedingung: das Element ohne Text, kein Datum", TERMS,
    (x) => edit(/<ram:Description>Zahlbar innerhalb von 30 Tagen ohne Abzug\.<\/ram:Description>/, "<ram:Description></ram:Description>")(x)],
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
  return { xrechnung: xr.xml, zugferd: zf.xml, warnings: [...(xr.warnings || [])].map((w) => w.field || w) };
}

/** For each variant: findings on the XRechnung CII and the ZUGFeRD EN 16931 CII file. */
export async function variantTable() {
  const rows = [];
  for (const [label, when, change] of VARIANTS) {
    const { xrechnung, zugferd, warnings } = files(when);
    const fix = change || ((x) => x);
    rows.push({ label, creatorWarnings: warnings, xrechnung: await check(fix(xrechnung), "xrechnung"), zugferd: await check(fix(zugferd), "") });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("variant | creator warns | XRechnung built-in | XRechnung official | ZUGFeRD built-in | ZUGFeRD official");
  for (const r of await variantTable()) {
    console.log(`${r.label} | ${r.creatorWarnings.join(", ") || "-"} | ${show(r.xrechnung.builtin)} | ${show(r.xrechnung.official)} | ${show(r.zugferd.builtin)} | ${show(r.zugferd.official)}`);
  }
}
