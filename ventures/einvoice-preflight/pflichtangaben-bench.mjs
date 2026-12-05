// E-Rechnung Pflichtangaben: the items § 14 Abs. 4 Satz 1 UStG asks for (Nr. 1 to 8), each taken
// out of one valid XRechnung (CII) from the creator, and what comes back: the preflight's own
// blocking rules, its warnings and, when slimdom and fontoxpath are installed, the official
// EN 16931 and XRechnung Schematron. It measures what e-rechnung-pflichtangaben.html says: which
// mandatory items a validator refuses a file without, which it lets through, and which content
// errors no validator can see.
//
//   node pflichtangaben-bench.mjs     # prints the table quoted on the page
//
// The gaps are made by editing bytes here or by changing the creator's draft. They stand for what a
// sender's software can get wrong and say nothing about any named product. The "Nr." column is our
// reading of § 14 Abs. 4 UStG mapped to EN 16931 business terms (bmf-fehlerart.mjs), not the BMF's.
// An observation about generated files, not a legal claim.
import { pathToFileURL } from "node:url";
import { draft, noDeliveryDateDraft, noSellerVatId, wrongRateDraft, wrongTaxAmount, xrechnung } from "./empfang-bench.mjs";
import { blankInvoiceNumber } from "./steuerberater-bench.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};
const drop = (xml, literal, what) => must(xml, xml.replace(literal, ""), what);

/** The seller's tax number (BT-32, schemeID FC) in place of the VAT ID: § 14 Abs. 4 Satz 1 Nr. 2
 * allows either. The number is a made-up example in the Berlin format. */
export const taxNumberInsteadOfVatId = (xml) =>
  must(xml, xml.replace('<ram:ID schemeID="VA">DE136695976</ram:ID>', '<ram:ID schemeID="FC">30/123/45678</ram:ID>'), "tax number");

/** A note (BT-22) saying the supply was on the issue date, added to a file with no BT-72. */
export const supplyDateNote = (xml) =>
  must(xml, xml.replace("</ram:IssueDateTime>\n", "</ram:IssueDateTime>\n    <ram:IncludedNote><ram:Content>Leistungsdatum entspricht Rechnungsdatum.</ram:Content></ram:IncludedNote>\n"), "note");

/** [§ 14 item, page label, XML] in the page's order. */
export function variants() {
  const xml = xrechnung();
  const noDate = xrechnung(noDeliveryDateDraft());
  return [
    ["–", "vollständig (alle Angaben vorhanden)", xml],
    ["Nr. 1", "Name des Verkäufers fehlt", drop(xml, "<ram:Name>Muster Software GmbH</ram:Name>", "seller name")],
    ["Nr. 1", "Straße des Verkäufers fehlt", drop(xml, "<ram:LineOne>Hauptstrasse 1</ram:LineOne>", "seller street")],
    ["Nr. 1", "Ort des Verkäufers fehlt", drop(xml, "<ram:CityName>Berlin</ram:CityName>", "seller city")],
    ["Nr. 1", "Name des Käufers fehlt", drop(xml, "<ram:Name>Kunde AG</ram:Name>", "buyer name")],
    ["Nr. 1", "Straße des Käufers fehlt", drop(xml, "<ram:LineOne>Marktplatz 2</ram:LineOne>", "buyer street")],
    ["Nr. 2", "USt-IdNr. fehlt, keine Steuernummer", noSellerVatId(xml)],
    ["Nr. 2", "Steuernummer statt USt-IdNr.", taxNumberInsteadOfVatId(xml)],
    ["Nr. 3", "Ausstellungsdatum fehlt", must(xml, xml.replace(/\s*<ram:IssueDateTime>[\s\S]*?<\/ram:IssueDateTime>/, ""), "issue date")],
    ["Nr. 4", "Rechnungsnummer leer", blankInvoiceNumber(xml)],
    ["Nr. 5", "Bezeichnung einer Leistung fehlt", drop(xml, "<ram:Name>Consulting</ram:Name>", "item name")],
    ["Nr. 5", "Menge einer Position fehlt", drop(xml, '<ram:BilledQuantity unitCode="HUR">2</ram:BilledQuantity>', "quantity")],
    ["Nr. 6", "Leistungsdatum fehlt", noDate],
    ["Nr. 6", "Leistungsdatum fehlt, Hinweis im Text", supplyDateNote(noDate)],
    ["Nr. 7", "Nettobetrag zum Steuersatz fehlt", drop(xml, "<ram:BasisAmount>150.00</ram:BasisAmount>", "basis amount")],
    ["Nr. 8", "Steuersatz in der Aufschlüsselung fehlt", must(xml, xml.replace("<ram:CategoryCode>S</ram:CategoryCode>\n        <ram:RateApplicablePercent>7</ram:RateApplicablePercent>", "<ram:CategoryCode>S</ram:CategoryCode>"), "breakdown rate")],
    ["Nr. 8", "Steuerbetrag passt nicht zum Satz", wrongTaxAmount(xml)],
    ["Nr. 8", "falscher Steuersatz (19 statt 7 %), richtig gerechnet", xrechnung(wrongRateDraft())],
  ];
}

const sorted = (findings) => [...new Set(findings.map((f) => f.rule))].sort();

/** For each file: read or not, built-in blocking rules, built-in warnings, official blocking rules
 * and official notes below error level (null when the official rules cannot run here or the file
 * was not read). */
export async function pflichtTable() {
  const out = [];
  for (const [nr, label, xml] of variants()) {
    const base = await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung" });
    if (base.readErrors?.length) {
      out.push({ nr, label, read: false, message: String(base.readErrors[0].error), blocking: [], warnings: [], official: null, officialNotes: null });
      continue;
    }
    const errors = base.reports[0].errors;
    const full = (await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung", schematron: true })).reports[0];
    const ran = full.schematron && full.schematron !== "unavailable";
    out.push({
      nr,
      label,
      read: true,
      blocking: sorted(errors.filter(isBlocking)),
      warnings: sorted(errors.filter((f) => !isBlocking(f))),
      official: ran ? sorted(full.errors.filter(isBlocking)).filter((id) => !errors.some((f) => f.rule === id)) : null,
      // Official findings below error level (BR-DE-TMP-32 is "information"): shown, never counted as a refusal.
      officialNotes: ran ? sorted(full.errors.filter((f) => !isBlocking(f))).filter((id) => !errors.some((f) => f.rule === id)) : null,
    });
  }
  return out;
}

export { draft };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("§ 14 | file | built-in blocking | built-in warnings | official blocking (beyond built-in) | official notes");
  for (const r of await pflichtTable()) {
    if (!r.read) { console.log(`${r.nr} | ${r.label} | not read: ${r.message.slice(0, 140)}`); continue; }
    console.log(`${r.nr} | ${r.label} | ${r.blocking.join(", ") || "none"} | ${r.warnings.join(", ") || "none"} | ${r.official === null ? "n/a" : r.official.join(", ") || "none"} | ${r.officialNotes === null ? "n/a" : r.officialNotes.join(", ") || "none"}`);
  }
}

/** A rule id as the page shows it: linked when its German rule page exists. */
export function ruleLink(id, exists) {
  const file = `rules/de/${id.toLowerCase()}.html`;
  return exists(file) ? `<a href="${file}">${id}</a>` : id;
}

/** One table row of e-rechnung-pflichtangaben.html for a measured result (German cells). */
export function rowHtml(r, exists) {
  const link = (ids) => ids.map((id) => ruleLink(id, exists)).join(", ");
  const builtin = r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : "keine Meldung";
  const parts = [];
  if (r.official?.length) parts.push(`abgewiesen: ${link(r.official)}`);
  if (r.officialNotes?.length) parts.push(`nur Hinweis: ${link(r.officialNotes)}`);
  const official = r.official === null ? "–" : parts.join("; ") || (r.blocking.length ? "abgewiesen (dieselben Regeln)" : "keine Meldung");
  return `<tr><td>${r.nr}</td><td>${r.label}</td><td>${builtin}</td><td>${official}</td></tr>`;
}
