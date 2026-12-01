// Kleinbetragsrechnung als E-Rechnung: a gross 142.80 euro invoice (under the 250 euro of
// § 33 UStDV) written by the creator (generate.mjs) as XRechnung (CII) and as ZUGFeRD
// EN 16931 (CII), then one thing left out at a time that § 33 UStDV lets a paper or PDF
// Kleinbetragsrechnung leave out, and each file checked by the preflight. It measures what
// e-rechnung-kleinbetragsrechnung.html says: a Kleinbetragsrechnung may stay a "sonstige
// Rechnung", but one sent as an E-Rechnung must carry what EN 16931 asks for.
//
//   node kleinbetrag-bench.mjs          # prints the table quoted on the page
//
// Two checks per file, as in kleinunternehmer-bench.mjs:
//   built-in   the preflight's own rules (profile "xrechnung" for the XRechnung file).
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's BT-24. Runs only when slimdom and fontoxpath are installed
//              (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// The creator refuses most omissions itself, so each is made by editing its XML afterwards:
// the files stand for ones written by other software. An observation about generated files,
// not a legal claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);

/** The example draft turned into a small trade invoice: one line, 120.00 net, 19 % VAT, 142.80 gross. */
export function draft() {
  const d = JSON.parse(readFileSync(DRAFT, "utf8"));
  d.seller.name = "Muster Werkzeugverleih e.K.";
  d.number = "KB-2026-0042";
  d.lines = [{ description: "Miete Bohrhammer, 1 Tag", quantity: 1, unit: "pieces", unit_price: 120, tax_percent: 19 }];
  return d;
}

const strip = (re) => (xml) => {
  const out = xml.replace(re, "");
  if (out === xml) throw new Error(`nothing removed by ${re}`);
  return out;
};

/** What § 33 UStDV lets a Kleinbetragsrechnung leave out, as edits of the generated CII. */
export const OMIT = {
  number: strip(/(?<=<rsm:ExchangedDocument>\s*)<ram:ID>[^<]*<\/ram:ID>/),
  buyer: strip(/(?<=<ram:BuyerTradeParty>)\s*<ram:Name>[^<]*<\/ram:Name>\s*<ram:PostalTradeAddress>[\s\S]*?<\/ram:PostalTradeAddress>/),
  taxId: strip(/\s*<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">[^<]*<\/ram:ID><\/ram:SpecifiedTaxRegistration>/),
  delivery: strip(/(?<=<ram:ApplicableHeaderTradeDelivery>)[\s\S]*?(?=<\/ram:ApplicableHeaderTradeDelivery>)/),
  buyerReference: strip(/\s*<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/),
  payment: strip(/\s*<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/),
};

/** [page label, edit of the generated XML]. Labels are the page's (German). */
export const VARIANTS = [
  ["nichts (vollständige E-Rechnung über 142,80 Euro brutto)", null],
  ["keine Rechnungsnummer (BT-1)", OMIT.number],
  ["kein Name und keine Anschrift des Kunden (BT-44, BG-8)", OMIT.buyer],
  ["keine USt-IdNr. und keine Steuernummer des Verkäufers (BT-31, BT-32)", OMIT.taxId],
  ["kein Liefer- oder Leistungsdatum (BT-72)", OMIT.delivery],
  ["keine Käuferreferenz oder Leitweg-ID (BT-10)", OMIT.buyerReference],
  ["keine Zahlungsangaben (BG-16)", OMIT.payment],
  ["nur die Angaben des § 33 UStDV (alles oben zugleich weggelassen)", (x) => Object.values(OMIT).reduce((acc, f) => f(acc), x)],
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

/** The two generated files, before any edit. */
export function files() {
  const d = draft();
  const xr = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  const zf = generateInvoice(d, { format: "cii", profile: "en16931" });
  if (!xr.ok || !zf.ok) throw new Error(`the creator refused the draft: ${JSON.stringify(xr.errors || zf.errors)}`);
  return { xrechnung: xr.xml, zugferd: zf.xml };
}

/** For each variant: findings on the XRechnung CII and the ZUGFeRD EN 16931 CII file. */
export async function variantTable() {
  const { xrechnung, zugferd } = files();
  const rows = [];
  for (const [label, edit] of VARIANTS) {
    const fix = edit || ((x) => x);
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
