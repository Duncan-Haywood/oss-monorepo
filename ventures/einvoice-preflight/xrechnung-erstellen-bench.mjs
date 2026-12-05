// XRechnung erstellen: the six German example invoices of xrechnung-erstellen.html
// (create-examples-de.mjs), each written by the creator as XRechnung UBL, XRechnung CII and a
// ZUGFeRD / Factur-X PDF with the XRechnung profile, then checked. It measures what the page
// says: which of the files the official rules accept, and how large each one is.
//
//   node xrechnung-erstellen-bench.mjs          # prints the table quoted on the page
//
// Two checks per file, as in xrechnung-zugferd-bench.mjs:
//   built-in   the preflight's own rules with profile "xrechnung". Always runs.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's own specification identifier (BT-24). Runs only when slimdom and
//              fontoxpath are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// An observation about generated files, not a legal validity claim: the Schematron is not the
// XML schema (XSD) check, and neither says whether the VAT treatment is right for a real sale.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { generateFacturX } from "./facturx-pdf.mjs";
import { readFontsSync } from "./facturx-pdf-node.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { DE_EXAMPLES, draftFor } from "./create-examples-de.mjs";

export const FORMATS = [
  ["XRechnung UBL", "ubl"],
  ["XRechnung CII", "cii"],
  ["ZUGFeRD-PDF (XRechnung)", "pdf"],
];

function split(findings) {
  return {
    blocking: findings.filter(isBlocking).map((f) => f.rule),
    other: findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`),
  };
}

async function check(name, source) {
  const profile = "xrechnung";
  const builtin = (await preflightDocuments([{ name, source }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name, source }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  const builtinIds = new Set(builtin.errors.map((f) => f.rule));
  return {
    builtin: split(builtin.errors),
    official: ran ? split(withOfficial.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

/** Writes one example in one format: { ok, warnings, name, source, bytes }. */
export function write(key, format) {
  const d = draftFor(key);
  if (format === "pdf") {
    const r = generateFacturX(d, { profile: "xrechnung", fonts: readFontsSync() });
    return { ok: r.ok, errors: r.errors, warnings: r.warnings, name: "x.pdf", source: r.pdf, bytes: r.pdf ? r.pdf.length : 0 };
  }
  const r = generateInvoice(d, { format, profile: "xrechnung" });
  return { ok: r.ok, errors: r.errors, warnings: r.warnings, name: "x.xml", source: r.xml, bytes: r.xml ? Buffer.byteLength(r.xml) : 0 };
}

/** For each example and format: the creator's warnings, both checks' findings and the size. */
export async function exampleTable() {
  const rows = [];
  for (const [key, ex] of Object.entries(DE_EXAMPLES)) {
    for (const [formatLabel, format] of FORMATS) {
      const out = write(key, format);
      if (!out.ok) throw new Error(`${key} ${format}: the creator refused the draft: ${JSON.stringify(out.errors)}`);
      rows.push({ key, label: ex.label, format: formatLabel, warnings: out.warnings.map((w) => w.path), bytes: out.bytes, result: await check(out.name, out.source) });
    }
  }
  return rows;
}

/** The electronic addresses (BT-34, BT-49) left out of the first example, one at a time: which
 * check notices? Quoted on the page's table of what XRechnung requires. */
export const OMISSIONS = [
  ["seller", (d) => { delete d.seller.endpoint; }],
  ["buyer", (d) => { delete d.buyer.endpoint; }],
];
export async function omissionTable() {
  const rows = [];
  for (const [who, apply] of OMISSIONS) {
    for (const [formatLabel, format] of FORMATS.filter(([, f]) => f !== "pdf")) {
      const d = draftFor("regel");
      apply(d);
      const r = generateInvoice(d, { format, profile: "xrechnung" });
      rows.push({ who, format: formatLabel, creatorWarns: r.warnings.some((w) => w.path === `${who}.endpoint`), result: await check("x.xml", r.xml) });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("example | format | creator warnings | built-in | official | bytes");
  for (const r of await exampleTable()) {
    console.log(`${r.label} | ${r.format} | ${r.warnings.join(", ") || "-"} | ${show(r.result.builtin)} | ${show(r.result.official)} | ${r.bytes}`);
  }
  console.log("\nleft out | format | creator warns | built-in | official");
  for (const r of await omissionTable()) console.log(`${r.who} e-address | ${r.format} | ${r.creatorWarns} | ${show(r.result.builtin)} | ${show(r.result.official)}`);
}
