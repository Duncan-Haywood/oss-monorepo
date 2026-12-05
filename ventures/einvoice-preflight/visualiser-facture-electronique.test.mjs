// The French viewer page, « Visualiser une facture électronique »: the same readers and the same
// renderer as the German XRechnung viewer (viewer-load.mjs, viewer.mjs), with lang "fr".
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { loadInvoiceForView } from "./viewer-load.mjs";
import { renderInvoiceHtml, formatDecimal, formatDate, describeFrameworkFr, documentTitle } from "./viewer.mjs";
import { generateInvoice } from "./generate.mjs";
import { FR_EXAMPLES, draftFor } from "./create-examples-fr.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url));
const html = read("visualiser-facture-electronique.html").toString("utf8");
const enc = (s) => new TextEncoder().encode(s);
const view = async (name, bytes) => {
  const { invoice, source } = await loadInvoiceForView(name, bytes, { lang: "fr" });
  return { source, out: renderInvoiceHtml(invoice, { source, lang: "fr" }) };
};

test("French page with the disclaimer, the local-only claim, the licence line and the usage opt-out", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /never uploaded/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, /recordUsage\(usageStorage\(\), optOut\.checked, "facture_viewed"\)/);
  assert.match(html, /id="usageOptOut"/);
  const description = html.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.ok(description.length <= 160, `description is ${description.length} characters`);
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.length <= 70, `title is ${title.length} characters`);
});

test("no price claim, no validity claim, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /est valide|conforme garanti|garantie de conformité/);
  assert.match(html, /Rien n'est encore en vente/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  assert.ok(ld.mainEntity.length >= 5);
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("the page imports only modules that exist, and links only to pages that exist", () => {
  for (const m of html.matchAll(/from "\.\/([\w.-]+\.mjs)"/g)) read(m[1]);
  for (const m of html.matchAll(/href="([\w-]+\.html)"/g)) read(m[1]);
  // The sample is a French creator example, which must exist.
  assert.match(html, /draftFor\("services"\)/);
  assert.ok(FR_EXAMPLES.services);
});

test("linked from the French pages, the German viewer, the checker, the sitemap and llms.txt", () => {
  for (const f of ["index.html", "verifier-facture-electronique.html", "creer-facture-electronique.html", "xrechnung-anzeigen.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f).toString("utf8"), /visualiser-facture-electronique\.html/, f);
  }
  assert.match(read("xrechnung-anzeigen.html").toString("utf8"), /hreflang="fr" href="[^"]+visualiser-facture-electronique\.html"/);
  assert.match(html, /hreflang="de" href="[^"]+xrechnung-anzeigen\.html"/);
});

test("amounts and dates are written the French way", () => {
  assert.equal(formatDecimal("1234.5", 2, " "), "1 234,50");
  assert.equal(formatDecimal("1234567.891", 2, " "), "1 234 567,891");
  assert.equal(formatDate("2026-09-02", "/"), "02/09/2026");
  // The German defaults are unchanged.
  assert.equal(formatDecimal("1234.5"), "1.234,50");
  assert.equal(formatDate("2026-09-02"), "02.09.2026");
});

test("the billing framework (BT-23) is named for the codes the French creator offers, and shown as written otherwise", () => {
  assert.equal(describeFrameworkFr("S1"), "prestation de services");
  assert.equal(describeFrameworkFr("b2"), "livraison de biens, déjà payée");
  assert.equal(describeFrameworkFr("M4"), "biens et services, facture définitive après acompte");
  for (const code of ["S5", "B8", "M9", "X1", "", "constructor"]) assert.equal(describeFrameworkFr(code), "", code);
});

test("every French creator example, as CII and as UBL, reads back in French with its SIREN, framework and coded notes", async () => {
  for (const key of Object.keys(FR_EXAMPLES)) {
    for (const format of ["cii", "ubl"]) {
      const r = generateInvoice(draftFor(key), { format, profile: "france" });
      assert.ok(r.ok, `${key} ${format}`);
      const { out } = await view(`x.xml`, enc(r.xml));
      assert.match(out, /<dt>SIREN<\/dt>/, `${key} ${format}`);
      assert.match(out, /Cadre de facturation \(BT-23\)/, `${key} ${format}`);
      assert.match(out, /Net à payer/, `${key} ${format}`);
      assert.doesNotMatch(out, /Rechnung|Umsatzsteuer|Zahlbetrag/, `${key} ${format}`);
      if (format === "ubl") assert.match(out, /<strong>Pénalités de retard<\/strong> <span class="code">\(PMD\)<\/span>/, key);
    }
  }
});

test("the services example shows the figures the creator wrote", async () => {
  const { xml } = generateInvoice(draftFor("services"), { format: "cii", profile: "france" });
  const { source, out } = await view("facture-exemple.xml", enc(xml));
  assert.equal(source, "EN 16931 (CII)");
  assert.match(out, /<p class="inv-kind">Facture<\/p><h2>N° F-2026-0101<\/h2>/);
  assert.match(out, /02\/11\/2026/);
  assert.match(out, /prestation de services <span class="code">\(S1\)<\/span>/);
  assert.match(out, /TVA 20 % sur 1 430,00 EUR<\/th><td class="num">286,00 EUR/);
  assert.match(out, /Total TTC<\/th><td class="num">1 716,00 EUR/);
  assert.match(out, /virement SEPA <span class="code">\(58\)<\/span>/);
});

test("a credit note, reverse charge and a Factur-X PDF read in French", async () => {
  const avoir = generateInvoice(draftFor("avoir"), { format: "cii", profile: "france" }).xml;
  assert.match((await view("a.xml", enc(avoir))).out, /<p class="inv-kind">Avoir<\/p>/);
  const btp = generateInvoice(draftFor("btp"), { format: "ubl", profile: "france" }).xml;
  assert.match((await view("b.xml", enc(btp))).out, /autoliquidation <span class="code">\(AE\)<\/span>/);
  const pdf = await view("factur-x-invoice.pdf", read("examples/factur-x-invoice.pdf"));
  assert.match(pdf.source, /XML CII extrait du PDF/);
  assert.match(pdf.out, /Montant HT/);
  assert.equal(documentTitle({ document_code: "constructor" }, { lang: "fr" }), "Facture");
});

test("file content is escaped in the French view too, coded notes included", async () => {
  const { xml } = generateInvoice(draftFor("services"), { format: "ubl", profile: "france" });
  const hostile = xml.replace("Accompagnement comptable", "&lt;img src=x onerror=alert(1)&gt;").replace("#PMD#", "#PMD#&lt;script&gt;");
  const { out } = await view("x.xml", enc(hostile));
  assert.doesNotMatch(out, /<img|<script/);
  assert.match(out, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test("non-invoices are refused with a French message", async () => {
  const fr = (name, bytes) => loadInvoiceForView(name, bytes, { lang: "fr" });
  await assert.rejects(fr("a.xml", new Uint8Array()), /Le fichier est vide/);
  await assert.rejects(fr("a.txt", enc("hello")), /n'est pas un fichier XML/);
  await assert.rejects(fr("a.xml", enc("<note>hi</note>")), /n'a pas pu être lu/);
  await assert.rejects(fr("a.pdf", enc("%PDF-1.4\n%%EOF")), /ne contient pas de facture électronique/);
});
