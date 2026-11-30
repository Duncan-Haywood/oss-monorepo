// Anhänge in der E-Rechnung: one valid XRechnung (CII) from the creator, then the ways a German
// seller's software attaches the time sheet, the measurement sheet (Aufmaß) or the delivery note
// that a paper invoice used to carry as extra pages: a PDF done right, a spreadsheet, a link
// instead of a file, and the mistakes (a MIME type the standard does not allow, "image/jpg",
// a Word file, a ZIP, two files with the same name, no file name, no document reference, the
// wrong type code, broken base64, a renamed file whose content is not what its MIME type says).
// Each file is checked by the preflight's own rules and, when slimdom and fontoxpath are installed,
// by the official EN 16931 and XRechnung Schematron.
// It measures what e-rechnung-anhang.html says: which attachment mistakes a validator refuses,
// and which it cannot see.
//
//   npm i --no-save slimdom fontoxpath   # the official rules (optional)
//   node anhang-bench.mjs                # prints the table quoted on the page
//
// The mistakes are made by editing bytes here. They stand for what a sender's software can get
// wrong and say nothing about any named product. An observation about generated files, not a
// legal or tax claim.
import { pathToFileURL } from "node:url";
import { xrechnung } from "./empfang-bench.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { ruleLink } from "./pflichtangaben-bench.mjs";

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};

/** A tiny but well-formed one-page PDF, the stand-in for a scanned time sheet. */
export const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "latin1",
).toString("base64");
/** The first bytes of a Word (.docx) file: a ZIP container. */
export const ZIP = Buffer.from("PK\u0003\u0004\u0014\u0000\u0006\u0000word/document.xml", "latin1").toString("base64");
/** A small CSV, the stand-in for a measurement sheet exported from a spreadsheet. */
export const CSV = Buffer.from("Pos;Bezeichnung;Menge;Einheit\n1;Wandfläche Flur;23,40;m2\n", "utf8").toString("base64");

/** One BG-24 in CII: BT-122 id, TypeCode 916, BT-123 description, BT-124 link or BT-125 file. */
export function supportingDocument({ id = "Stundenzettel-KW47", typeCode = "916", name = "Stundenzettel KW 47", uri, mime = "application/pdf", filename = "stundenzettel-kw47.pdf", data = PDF, embed = true } = {}) {
  const parts = [];
  if (id !== null) parts.push(`<ram:IssuerAssignedID>${id}</ram:IssuerAssignedID>`);
  if (uri) parts.push(`<ram:URIID>${uri}</ram:URIID>`);
  if (typeCode !== null) parts.push(`<ram:TypeCode>${typeCode}</ram:TypeCode>`);
  if (name) parts.push(`<ram:Name>${name}</ram:Name>`);
  if (embed) {
    const attrs = [mime !== null ? `mimeCode="${mime}"` : "", filename !== null ? `filename="${filename}"` : ""].filter(Boolean).join(" ");
    parts.push(`<ram:AttachmentBinaryObject ${attrs}>${data}</ram:AttachmentBinaryObject>`);
  }
  return `<ram:AdditionalReferencedDocument>${parts.join("")}</ram:AdditionalReferencedDocument>`;
}

/** The documents added where CII puts BG-24: after the order reference, in the header agreement. */
export const withDocuments = (xml, ...docs) =>
  must(xml, xml.replace("</ram:BuyerOrderReferencedDocument>\n", `</ram:BuyerOrderReferencedDocument>\n      ${docs.join("\n      ")}\n`), "BG-24");

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** [page label, XML] in the page's order. */
export function variants() {
  const base = xrechnung();
  const add = (...o) => withDocuments(base, ...o.map(supportingDocument));
  return [
    ["ohne Anhang (zum Vergleich)", base],
    ["Stundenzettel als PDF, richtig angehängt", add({})],
    ["Aufmaß als Excel-Datei (.xlsx)", add({ id: "Aufmass-1", name: "Aufmaß Wohnung 3", mime: XLSX, filename: "aufmass.xlsx", data: ZIP })],
    ["Aufmaß als CSV", add({ id: "Aufmass-1", name: "Aufmaß Wohnung 3", mime: "text/csv", filename: "aufmass.csv", data: CSV })],
    ["nur ein Link auf den Stundenzettel, keine Datei", add({ uri: "https://muster.example/belege/stundenzettel-kw47.pdf", embed: false })],
    ["Foto vom Lieferschein als „image/jpg“", add({ id: "Lieferschein-881", name: "Lieferschein 881", mime: "image/jpg", filename: "lieferschein.jpg" })],
    ["MIME-Typ groß geschrieben „application/PDF“", add({ mime: "application/PDF" })],
    ["Word-Datei (.docx) angehängt", add({ id: "Bericht-1", name: "Baustellenbericht", mime: DOCX, filename: "bericht.docx", data: ZIP })],
    ["Fotos als ZIP-Archiv", add({ id: "Fotos-1", name: "Fotos Baustelle", mime: "application/zip", filename: "fotos.zip", data: ZIP })],
    ["zwei Anhänge mit demselben Dateinamen", add({}, { id: "Stundenzettel-KW48", name: "Stundenzettel KW 48" })],
    ["gleicher Name, andere Groß-/Kleinschreibung", add({}, { id: "Stundenzettel-KW48", name: "Stundenzettel KW 48", filename: "Stundenzettel-KW47.pdf" })],
    ["Anhang ohne Dateinamen", add({ filename: null })],
    ["Anhang ohne MIME-Typ", add({ mime: null })],
    ["Anhang ohne Belegkennung (BT-122)", add({ id: null })],
    ["Anhang ohne Typcode 916", add({ typeCode: null })],
    ["Base64 beschädigt", add({ data: `${PDF.slice(0, 40)}!!${PDF.slice(40)}` })],
    ["Word-Datei als „application/pdf“ ausgegeben", add({ data: ZIP })],
  ];
}

const sorted = (findings) => [...new Set(findings.map((f) => f.rule))].sort();

/** For each file: read or not, built-in blocking rules, built-in warnings, and official blocking
 * rules beyond the built-in ones (null when the official rules cannot run here). */
export async function attachmentTable() {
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
  for (const r of await attachmentTable()) {
    if (!r.read) { console.log(`${r.label} | not read: ${r.message.slice(0, 160)}`); continue; }
    console.log(`${r.label} | ${r.blocking.join(", ") || "none"} | ${r.warnings.join(", ") || "none"} | ${r.official === null ? "n/a" : r.official.join(", ") || "none"} | ${r.officialNotes === null ? "n/a" : r.officialNotes.join(", ") || "none"}`);
  }
}

/** One table row of e-rechnung-anhang.html for a measured result (German cells). */
export function rowHtml(r, exists) {
  const link = (ids) => ids.map((id) => ruleLink(id, exists)).join(", ");
  const builtin = [r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : "", r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : ""].filter(Boolean).join("; ") || "keine Meldung";
  const parts = [];
  if (r.official?.length) parts.push(`abgewiesen: ${link(r.official)}`);
  if (r.officialNotes?.length) parts.push(`nur Hinweis: ${link(r.officialNotes)}`);
  const official = r.official === null ? "–" : parts.join("; ") || (r.blocking.length ? "abgewiesen (dieselben Regeln)" : "keine Meldung");
  return `<tr><td>${r.label}</td><td>${builtin}</td><td>${official}</td></tr>`;
}
