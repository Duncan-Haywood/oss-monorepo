// ZUGFeRD-Fehler: an invented German B2B invoice made by this tool's Factur-X / ZUGFeRD writer
// (facturx-pdf.mjs, profile EN 16931) and then changed one thing at a time, the way a PDF tool,
// an export setting or a hand edit changes it: the attachment's name, the PDF/A marker, the
// AFRelationship, the XMP profile, the catalog's /AF, the stream's MIME type, a password, a plain
// PDF with no XML, a ZUGFeRD 1.0 file, a wrong total, a page that shows a
// different price than the XML, and the XRECHNUNG profile without a buyer reference. It measures
// what zugferd-fehler.html says: which of these the official rules reject, which only this tool's
// own envelope checks catch, which the tool refuses to read, and which nothing catches.
//
//   npm i --no-save slimdom fontoxpath     # the official rules (else the official column is null)
//   node zugferd-bench.mjs                 # prints the table quoted on the page
//
// PDF edits keep every byte length (names and markers of equal length, removed keys blanked with
// spaces), so the cross-reference table stays right and the file still opens. Invented figures; an
// observation about generated files, not a legal or tax claim, and not any receiver's acceptance.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { buildInvoice, toCii } from "./generate.mjs";
import { generateFacturX, writeFacturXPdf } from "./facturx-pdf.mjs";
import { buildPdfWithAttachment } from "./facturx.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const fonts = {
  regular: new Uint8Array(fs.readFileSync(new URL("./fonts/PreflightSans-Regular.ttf", import.meta.url))),
  bold: new Uint8Array(fs.readFileSync(new URL("./fonts/PreflightSans-Bold.ttf", import.meta.url))),
};
export const DATE = new Date("2026-11-30T09:00:00Z");
// Byte-exact: one char per byte (a "latin1" TextDecoder is windows-1252 and would turn 0x80-0x9F
// in the font streams into other code points, so writing them back would change the bytes).
const bytesToString = (bytes) => { let out = ""; for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192)); return out; };
const fromLatin1 = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** A joinery in Freiburg invoices a hotel for built-in furniture: German seller and buyer, 19 %. */
export function draft() {
  return {
    number: "SR-2026-0457",
    issue_date: "2026-11-27",
    due_date: "2026-12-11",
    delivery_date: "2026-11-25",
    currency: "EUR",
    buyer_reference: "Bestellung 4711 Zimmer 201-208",
    seller: {
      name: "Schreinerei Beispiel GmbH", street: "Habsburgerstr. 12", postal_code: "79104", city: "Freiburg im Breisgau", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@schreinerei-beispiel.example" },
      contact: { name: "Eva Beispiel", phone: "+49 761 123456", email: "rechnung@schreinerei-beispiel.example" },
    },
    buyer: {
      name: "Hotel Beispielhof KG", street: "Kaiser-Joseph-Str. 200", postal_code: "79098", city: "Freiburg im Breisgau", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "eingangsrechnung@beispielhof.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Einbauschrank Eiche, nach Aufmaß", quantity: 8, unit: "C62", unit_price: 1450, tax_percent: 19 },
      { description: "Montage", quantity: 16, unit: "HUR", unit_price: 62, tax_percent: 19 },
    ],
  };
}

/** 8 x 1,450 + 16 h x 62 = 12,592.00 net, 2,392.48 VAT, 14,984.48 gross. */
export const NET = 12592;

const make = (d = draft(), profile = "en16931") => {
  const g = generateFacturX(d, { profile, fonts, date: DATE });
  if (!g.ok) throw new Error(`the writer refused the draft: ${JSON.stringify(g.errors)}`);
  return g;
};

/** Replace `from` with `to` of the same byte length in the PDF; throws when absent or unequal. */
export function sameLength(pdf, from, to, { all = false } = {}) {
  if (from.length !== to.length) throw new Error(`"${from}" and "${to}" differ in length`);
  const text = bytesToString(pdf);
  if (!text.includes(from)) throw new Error(`"${from}" not in the PDF`);
  return fromLatin1(all ? text.replaceAll(from, to) : text.replace(from, to));
}
const blank = (pdf, re) => {
  const text = bytesToString(pdf);
  const m = text.match(re);
  if (!m) throw new Error(`${re} not in the PDF`);
  return sameLength(pdf, m[0], " ".repeat(m[0].length), { all: true });
};

/** The same PDF writer, with another XML attached (the page drawn from `doc`). */
const withXml = (edit, d = draft()) => {
  const built = buildInvoice(d, { profile: "en16931" });
  return writeFacturXPdf(built.doc, edit(toCii(built.doc)), { fonts, date: DATE });
};

// A ZUGFeRD 1.0 file's root (CrossIndustryDocument), cut down: enough for a reader to know it.
const ZUGFERD_1 = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryDocument xmlns:rsm="urn:ferd:CrossIndustryDocument:invoice:1p0" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:12" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:15">
  <rsm:SpecifiedExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:ferd:CrossIndustryDocument:invoice:1p0:comfort</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:SpecifiedExchangedDocumentContext>
  <rsm:HeaderExchangedDocument><ram:ID>SR-2026-0457</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">20261127</udt:DateTimeString></ram:IssueDateTime></rsm:HeaderExchangedDocument>
</rsm:CrossIndustryDocument>
`;

// A PDF with one page of text and no attachment: what "PDF-Rechnung" means in most offices.
export function plainPdf() {
  const page = "BT /F1 12 Tf 50 780 Td (Rechnung SR-2026-0457, Schreinerei Beispiel GmbH, 14.984,48 EUR) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${page.length} >>\nstream\n${page}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => { const at = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return fromLatin1(out);
}

/** Each case: a label (German, the page's) and a function giving the file's bytes. */
export const CASES = [
  ["richtig: ZUGFeRD EN 16931 als PDF/A-3, Anhang factur-x.xml", () => make().pdf],
  ["Anhang umbenannt in „rechnung.xml“", () => sameLength(make().pdf, "factur-x.xml", "rechnung.xml", { all: true })],
  ["PDF ohne PDF/A-3-Kennung (als PDF/A-1 gespeichert)", () => sameLength(make().pdf, "<pdfaid:part>3<", "<pdfaid:part>1<")],
  ["Anhang ohne AFRelationship", () => blank(make().pdf, /\/AFRelationship \/Alternative/)],
  ["Anhang ohne MIME-Typ (/Subtype)", () => blank(make().pdf, /\/Subtype \/text#2Fxml/)],
  ["Katalog ohne /AF-Verweis auf den Anhang", () => blank(make().pdf, /\/AF \[\d+ 0 R\]/)],
  ["PDF-Metadaten sagen BASIC, die XML EN 16931", () => sameLength(make().pdf, ">EN 16931<", ">BASIC   <")],
  ["Gesamtbetrag in der XML um 100 Euro zu hoch", () => withXml((xml) => xml.replace(/<ram:GrandTotalAmount>14984\.48</, "<ram:GrandTotalAmount>15084.48<").replace(/<ram:DuePayableAmount>14984\.48</, "<ram:DuePayableAmount>15084.48<"))],
  ["PDF-Seite zeigt 1.450 Euro je Schrank, die XML 1.405 Euro", () => {
    const shown = buildInvoice(draft(), { profile: "en16931" }).doc;
    const d = draft(); d.lines[0].unit_price = 1405;
    return writeFacturXPdf(shown, toCii(buildInvoice(d, { profile: "en16931" }).doc), { fonts, date: DATE });
  }],
  // Checked with the XRechnung profile chosen, as the page's button opens the checker.
  ["Profil XRECHNUNG ohne Käuferreferenz (BT-10)", Object.assign(() => {
    const d = draft(); delete d.buyer_reference;
    return make(d, "xrechnung").pdf;
  }, { profile: "xrechnung" })],
  ["PDF mit Kennwort geschützt", () => buildPdfWithAttachment(make().xml, "factur-x.xml", { encrypt: true })],
  ["nur PDF, keine XML angehängt", () => plainPdf()],
  ["ZUGFeRD 1.0 (CrossIndustryDocument)", () => buildPdfWithAttachment(ZUGFERD_1, "ZUGFeRD-invoice.xml")],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity || "error"})`);
  return { blocking: [...new Set(blocking)], other: [...new Set(other)] };
}

async function check(pdf, profile = "") {
  const inputs = () => [{ name: "rechnung.pdf", source: pdf }];
  const builtin = await preflightDocuments(inputs(), { profile });
  if (builtin.readErrors?.length || !builtin.reports.length) {
    return { refused: (builtin.readErrors || []).map((e) => e.message || e.error || String(e)), builtin: null, official: null };
  }
  const withOfficial = (await preflightDocuments(inputs(), { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  const builtinIds = new Set(builtin.reports[0].errors.map((f) => f.rule));
  return {
    refused: [],
    builtin: split(builtin.reports[0].errors),
    official: ran ? split(withOfficial.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

/** For each case: the file and both checks (or the reader's refusal). */
export async function caseTable() {
  const rows = [];
  for (const [label, makeFile] of CASES) {
    const pdf = makeFile();
    rows.push({ label, pdf, result: await check(pdf, makeFile.profile) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("case | official | built-in");
  for (const r of await caseTable()) {
    const res = r.result;
    if (res.refused.length) console.log(`${r.label} | - | refused: ${res.refused.join(" / ")}`);
    else console.log(`${r.label} | ${show(res.official)} | ${show(res.builtin)}`);
  }
}

// Not measured here: ZUGFeRD MINIMUM and BASIC WL. A real file of those profiles carries less than
// this invoice (no lines in MINIMUM), so relabelling the EN 16931 XML would not be one; the paid
// edition's INV-067 is tested on its own in einvoice-pro's de-profile.test.mjs.
