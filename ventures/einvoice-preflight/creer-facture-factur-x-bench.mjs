// Créer une facture Factur-X: the six French example invoices of creer-facture-factur-x.html
// (create-examples-fr.mjs), each written by the creator with the France profile as CII, UBL and a
// Factur-X PDF, then checked. It measures what the page says: which files the official rules
// accept, and how large each one is.
//
//   npm i --no-save slimdom fontoxpath   # the official rules (EN 16931 + FNFE-MPE's BR-FR)
//   node creer-facture-factur-x-bench.mjs
//
// Two checks per file, as in micro-entrepreneur-bench.mjs:
//   built-in   the preflight's own rules with profile "france". Always runs.
//   official   the published EN 16931 Schematron and the BR-FR rules, run in the plain-JS route.
//              Only when slimdom and fontoxpath are installed; otherwise null.
//
// An observation about generated files, not a legal validity claim: the Schematron is not the
// XML schema (XSD) check, a plateforme agréée may run more controls, and neither says whether the
// VAT treatment is right for a real sale.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { generateFacturX } from "./facturx-pdf.mjs";
import { readFontsSync } from "./facturx-pdf-node.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { FR_EXAMPLES, draftFor } from "./create-examples-fr.mjs";

export const FORMATS = [
  ["CII", "cii"],
  ["UBL", "ubl"],
  ["Factur-X (PDF)", "pdf"],
];

function split(findings) {
  return {
    blocking: [...new Set(findings.filter(isBlocking).map((f) => f.rule))],
    other: [...new Set(findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`))],
  };
}

async function check(name, source) {
  const profile = "france";
  const builtin = (await preflightDocuments([{ name, source }], { profile })).reports[0];
  const both = (await preflightDocuments([{ name, source }], { profile, schematron: true })).reports[0];
  const ran = both.schematron === "ok";
  const builtinIds = new Set(builtin.errors.map((f) => f.rule));
  return {
    builtin: split(builtin.errors),
    official: ran ? split(both.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

/** Writes one example in one format: { ok, errors, warnings, name, source, bytes }. */
export function write(key, format, edit = (d) => d) {
  const d = edit(draftFor(key)) || draftFor(key);
  if (format === "pdf") {
    const r = generateFacturX(d, { profile: "france", fonts: readFontsSync() });
    return { ok: r.ok, errors: r.errors, warnings: r.warnings, name: "x.pdf", source: r.pdf, bytes: r.pdf ? r.pdf.length : 0 };
  }
  const r = generateInvoice(d, { format, profile: "france" });
  return { ok: r.ok, errors: r.errors, warnings: r.warnings, name: "x.xml", source: r.xml, bytes: r.xml ? Buffer.byteLength(r.xml) : 0 };
}

/** For each example and format: the creator's warnings, both checks' findings and the size. */
export async function exampleTable() {
  const rows = [];
  for (const [key, ex] of Object.entries(FR_EXAMPLES)) {
    for (const [formatLabel, format] of FORMATS) {
      const out = write(key, format);
      if (!out.ok) throw new Error(`${key} ${format}: the creator refused the draft: ${JSON.stringify(out.errors)}`);
      rows.push({ key, label: ex.label, format: formatLabel, warnings: out.warnings.map((w) => w.path), bytes: out.bytes, result: await check(out.name, out.source) });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "aucun" : "n/a");
  console.log("example | format | creator warnings | built-in | official | bytes");
  for (const r of await exampleTable()) {
    console.log(`${r.label} | ${r.format} | ${r.warnings.join(", ") || "-"} | ${show(r.result.builtin)} | ${show(r.result.official)} | ${r.bytes}`);
  }
}
