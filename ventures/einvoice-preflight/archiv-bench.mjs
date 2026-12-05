// E-Rechnung archivieren: one invoice from the creator (generate.mjs) as an XRechnung (CII) and
// as a ZUGFeRD PDF (facturx-pdf.mjs, profile EN 16931), then put through the things that happen
// to a file between the inbox and the archive. Each copy is checked by the preflight and its
// SHA-256 compared with the file as received. It measures what e-rechnung-archivieren.html says:
// a validator tells you whether a file is a valid e-invoice, not whether it is still the file
// you received; only a checksum taken on receipt answers that.
//
//   node archiv-bench.mjs          # prints the table quoted on the page
//
// The changes are made by editing bytes here, standing for what other software does to a file
// (an editor that re-indents, a PDF tool that drops the attachment, someone who swaps the IBAN).
// They say nothing about any named product. An observation about generated files, not a legal
// claim and not an archive.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateFacturX } from "./facturx-pdf.mjs";
import { readFontsSync } from "./facturx-pdf-node.mjs";
import { generateInvoice } from "./generate.mjs";
import { inspectInvoiceSource, isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
const FIXED_DATE = new Date("2026-11-29T09:00:00Z");
export const IBAN = "DE02120300000000202051";
export const OTHER_IBAN = "DE89370400440532013000";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const draft = () => JSON.parse(readFileSync(DRAFT, "utf8"));

/** The two files as received: XRechnung CII text and ZUGFeRD EN 16931 PDF bytes. */
export function originals() {
  const xr = generateInvoice(draft(), { format: "cii", profile: "xrechnung" });
  if (!xr.ok) throw new Error(`creator refused the XRechnung: ${JSON.stringify(xr.errors)}`);
  const zf = generateFacturX(draft(), { profile: "en16931", fonts: readFontsSync(), date: FIXED_DATE });
  if (!zf.ok) throw new Error(`creator refused the ZUGFeRD: ${JSON.stringify(zf.errors)}`);
  return { xml: xr.xml, pdf: zf.pdf };
}

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};

/** Every element on its own line, indented: what an XML editor's "format document" does. */
export function reindent(xml) {
  let depth = 0;
  const out = [];
  for (const token of xml.replace(/>\s*</g, ">\n<").split("\n")) {
    const t = token.trim();
    if (!t) continue;
    if (/^<\//.test(t)) depth -= 1;
    out.push("  ".repeat(Math.max(depth, 0)) + t);
    if (/^<[^!?/][^>]*[^/]>$/.test(t) && !/<\/[^>]+>$/.test(t)) depth += 1;
  }
  return must(xml, `${out.join("\n")}\n`, "reindent");
}

/** The XML with a Windows line ending after every element: what a mail gateway or a copy
 * between systems can do to a text attachment. */
export const crlf = (xml) => must(xml, xml.replace(/>\n/g, ">\r\n").replace(/></g, ">\r\n<"), "crlf");

/** The seller's IBAN (BT-84) swapped for another valid one: the manipulated-invoice case. */
export const swapIban = (text) => must(text, text.replaceAll(IBAN, OTHER_IBAN), "iban");

/** The ZUGFeRD PDF with its attachment unlinked, same length so every offset stays right: the
 * page still shows the invoice, but no XML is attached any more. Stands for a PDF re-made from
 * the view (printed again, converted, "optimised") by a tool that does not carry attachments. */
export function dropAttachment(pdf) {
  const text = Buffer.from(pdf).toString("latin1");
  const out = text.replaceAll("/EmbeddedFiles", "/XmbeddedFiles").replaceAll("/AF ", "/XF ").replaceAll("/EmbeddedFile", "/XmbeddedFile");
  return Buffer.from(must(text, out, "drop attachment"), "latin1");
}

/** The IBAN swapped inside the PDF's embedded XML, same length so the offsets hold. The writer
 * stores that XML uncompressed and draws the page with subset fonts (glyph ids, not letters), so
 * the IBAN appears exactly once in the file's bytes: in the XML. The page a person reads keeps
 * the old IBAN; the structured part, which the BMF makes binding, carries the new one. */
export const ibanCount = (pdf) => Buffer.from(pdf).toString("latin1").split(IBAN).length - 1;
function pdfSwapIban(pdf) {
  if (ibanCount(pdf) !== 1) throw new Error(`expected the IBAN once in the PDF, found ${ibanCount(pdf)}`);
  return Buffer.from(swapIban(Buffer.from(pdf).toString("latin1")), "latin1");
}

/** [page label, file kind, bytes] for each copy. Labels are the page's (German). */
export function variants() {
  const { xml, pdf } = originals();
  const rows = [
    ["XRechnung, unverändert wie empfangen", "xml", Buffer.from(xml, "utf8")],
    ["XRechnung, im Editor neu formatiert (eingerückt)", "xml", Buffer.from(reindent(xml), "utf8")],
    ["XRechnung, Zeilenenden auf Windows (CRLF) umgestellt", "xml", Buffer.from(crlf(xml), "utf8")],
    ["XRechnung, IBAN (BT-84) gegen eine andere gültige getauscht", "xml", Buffer.from(swapIban(xml), "utf8")],
    ["ZUGFeRD-PDF, unverändert wie empfangen", "pdf", Buffer.from(pdf)],
    ["ZUGFeRD-PDF, angehängte XML entfernt (Seite unverändert)", "pdf", dropAttachment(pdf)],
  ];
  rows.push(["ZUGFeRD-PDF, IBAN in der XML getauscht (Seite zeigt die alte)", "pdf", pdfSwapIban(pdf)]);
  return { rows, original: { xml: sha256(Buffer.from(xml, "utf8")), pdf: sha256(Buffer.from(pdf)) } };
}

async function check(name, bytes) {
  const source = name.endsWith(".pdf") ? new Uint8Array(bytes) : bytes.toString("utf8");
  const profile = name.endsWith(".pdf") ? "" : "xrechnung";
  const out = await preflightDocuments([{ name, source }], { profile });
  if (out.readErrors?.length) return { read: false, blocking: [], official: null, iban: null, message: String(out.readErrors[0].error) };
  const official = (await preflightDocuments([{ name, source }], { profile, schematron: true })).reports[0];
  const ran = official.schematron && official.schematron !== "unavailable";
  const { invoice } = await inspectInvoiceSource(name, source);
  return {
    read: true,
    blocking: out.reports[0].errors.filter(isBlocking).map((f) => f.rule),
    official: ran ? official.errors.filter(isBlocking).map((f) => f.rule) : null,
    iban: invoice.payment?.iban ?? null,
  };
}

/** For each copy: does the preflight read it, which blocking rules fire, and is it still
 * byte-for-byte the file received (SHA-256)? */
export async function archiveTable() {
  const { rows, original } = variants();
  const out = [];
  for (const [label, kind, bytes] of rows) {
    const c = await check(kind === "pdf" ? "rechnung.pdf" : "rechnung.xml", bytes);
    out.push({ label, kind, ...c, sameHash: sha256(bytes) === original[kind] });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("copy | read as e-invoice | built-in blocking | official blocking | IBAN read | same SHA-256 as received");
  for (const r of await archiveTable()) {
    console.log(`${r.label} | ${r.read ? "yes" : `no (${r.message})`} | ${r.blocking.join(", ") || "none"} | ${r.official === null ? "n/a" : r.official.join(", ") || "none"} | ${r.iban ?? "-"} | ${r.sameHash ? "yes" : "no"}`);
  }
}
