#!/usr/bin/env node
// The worked example on the "example" page: one XRechnung with four everyday mistakes, run through
// the real paid pipeline (../einvoice-preflight/pro/check.mjs: validate, explain, safe fixes,
// re-validate) in German, French, English and Dutch. Nothing on that page is written by hand: the
// findings, explanations, diff and re-check come from content/sample-report.json, which this
// script writes and test/sample.test.mjs regenerates and compares, so the page cannot drift from
// what the product does.
//
//   node build-sample.mjs        # rewrite content/sample-report.json after an engine change
//
// The site build (build.mjs) stays dependency-free: it reads the JSON, never the engine.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const APP = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(APP, "..", "einvoice-preflight");
export const SAMPLE_JSON = join(APP, "content", "sample-report.json");
export const SAMPLE_FILE = "RE-2026-0107.xml";
export const SAMPLE_LANGS = ["de", "fr", "en", "nl"];

/**
 * The mistakes, applied to the engine's own valid XRechnung 3.0 CII example (examples/
 * xrechnung-cii-invoice.xml). Each is one that invoicing software or a hand edit really makes:
 * a German date where CII wants YYYYMMDD, a currency in lower case, one mistyped character in the
 * Leitweg-ID, and a seller contact without a phone number. The base file also has no delivery date,
 * which the official rules let through; the warning on it is part of the example on purpose.
 */
export const MISTAKES = [
  { id: "date", from: 'format="102">20260902</udt:DateTimeString>', to: 'format="102">02.09.2026</udt:DateTimeString>' },
  { id: "currency", from: "<ram:InvoiceCurrencyCode>EUR<", to: "<ram:InvoiceCurrencyCode>eur<" },
  { id: "leitweg", from: "<ram:BuyerReference>04011000-12345-03<", to: "<ram:BuyerReference>04011000-12345-04<" },
  {
    id: "phone",
    from: "<ram:TelephoneUniversalCommunication><ram:CompleteNumber>+49 30 1234567</ram:CompleteNumber></ram:TelephoneUniversalCommunication>\n",
    to: "",
  },
];

/** The sample invoice as uploaded: the valid example with MISTAKES applied (each must apply once). */
export function sampleInput() {
  let xml = readFileSync(join(ENGINE, "examples", "xrechnung-cii-invoice.xml"), "utf8");
  // The example's opening comment describes a correct file; the sample says what it is instead.
  xml = xml.replace(
    /<!--[\s\S]*?-->/,
    `<!--
  Sample for the worked example on the einvoice-site "example" page: the valid XRechnung 3.0 CII
  example from apps/einvoice-preflight with four mistakes put in on purpose (issue date written
  02.09.2026, currency "eur", one wrong digit in the Leitweg-ID, no seller phone). Fictitious
  parties; the VAT number and IBAN are public test values.
-->`,
  );
  for (const m of MISTAKES) {
    const at = xml.indexOf(m.from);
    if (at < 0 || xml.indexOf(m.from, at + 1) >= 0) throw new Error(`sample mistake ${m.id} does not apply exactly once`);
    xml = xml.replace(m.from, m.to);
  }
  return xml;
}

/** @param {any} f one explained finding from checkInvoice */
const finding = (f) => ({
  rule: f.rule,
  ...(f.severity ? { severity: f.severity } : {}),
  path: f.path ?? null,
  message: f.message,
  source: f.explanation.source,
  title: f.explanation.title,
  action: f.explanation.action,
  ...(f.explanation.notice ? { notice: f.explanation.notice } : {}),
});

/** Runs the paid pipeline on the sample in every site language; returns what the page shows. */
export async function sampleReport() {
  const { checkInvoice, validate, passes } = await import(join(ENGINE, "pro", "check.mjs"));
  const input = sampleInput();
  /** @type {Record<string, any>} */
  const byLang = {};
  let shared = null;
  let sharedKey = "";
  for (const lang of SAMPLE_LANGS) {
    const r = await checkInvoice({ name: SAMPLE_FILE, source: input }, { lang, profile: "auto", fix: true });
    if (!r.fixes?.content) throw new Error("the sample's safe fixes did not apply");
    const common = {
      file: r.file,
      sha256: r.sha256,
      bytes: r.bytes,
      profile: r.profile,
      profileDetected: Boolean(r.profileDetected),
      status: r.status,
      bmf: r.bmf ?? null,
      applied: r.fixes.applied.map((a) => ({ id: a.id, resolves: a.resolves, changes: a.changes })),
      skipped: r.fixes.skipped,
      diff: r.fixes.diff,
      fixedSha256: r.fixes.sha256,
      revalidationStatus: r.fixes.revalidation.status,
    };
    const key = JSON.stringify(common);
    if (shared && sharedKey !== key) throw new Error(`${lang}: the verdict differs by language`);
    if (!shared) shared = common;
    sharedKey = key;
    byLang[lang] = {
      findings: r.findings.map(finding),
      labels: Object.fromEntries(r.fixes.applied.map((a) => [a.id, a.label[lang] ?? null])),
      remaining: r.fixes.revalidation.findings.map(finding),
    };
    // Independent re-check of the corrected file, not only the pipeline's own state.
    if (lang === "en") {
      const again = await validate(SAMPLE_FILE, r.fixes.content, { profile: r.profile });
      shared.fixedPasses = passes(again);
      shared.fixedRules = again.findings.map((f) => f.rule);
      shared.fixed = r.fixes.content;
    }
  }
  return { generatedBy: "build-sample.mjs", input, ...shared, langs: byLang };
}

/** The JSON exactly as written to disk (stable key order, trailing newline). */
export const serialise = (report) => `${JSON.stringify(report, null, 2)}\n`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await sampleReport();
  writeFileSync(SAMPLE_JSON, serialise(report));
  const n = report.langs.en.findings.length;
  console.log(`wrote ${SAMPLE_JSON}: ${n} findings, ${report.applied.length} safe fixes, ${report.langs.en.remaining.length} left`);
}
