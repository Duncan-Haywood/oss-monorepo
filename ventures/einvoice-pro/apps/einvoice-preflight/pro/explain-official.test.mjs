// Official rule ids (EN 16931 BR-*, XRechnung BR-DE-*, Peppol, BR-FR-*) get the plain-language text
// of our public rule page, in the reader's language, without a model key.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { DATA_DIR, TWINS, buildCatalog, renderModule } from "./build-official-catalog.mjs";
import { TEMPLATES } from "./explain-catalog.mjs";
import { OFFICIAL_TEMPLATES } from "./explain-catalog-official.mjs";
import { CHECKER_NOTICE, CHECKER_NOTICE_ORIGINAL, ENGLISH_ONLY_NOTICE, OFFICIAL_NOTICE, explainFindings } from "./explain.mjs";
import { renderInvoiceView } from "./view.mjs";
import { safeRuleUrl, summarizeResult } from "./web/workspace-lib.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("./explain-catalog-official.mjs", import.meta.url));

test("the committed catalog matches the free edition's rule data", { skip: !existsSync(DATA_DIR) && "free edition not in this checkout" }, () => {
  assert.equal(readFileSync(OUT, "utf8"), renderModule(buildCatalog()), "run: node pro/build-official-catalog.mjs");
});

test("the catalog covers the official rule families the audit found uncovered", () => {
  const ids = Object.keys(OFFICIAL_TEMPLATES);
  assert.ok(ids.length >= 190, `${ids.length} rules`);
  for (const id of ["BR-CO-15", "BR-CO-10", "BR-DE-15", "BR-DE-2", "BR-DE-9", "PEPPOL-EN16931-R003", "BR-FR-02", "BR-01"]) {
    assert.ok(OFFICIAL_TEMPLATES[id], id);
  }
  for (const [id, t] of Object.entries(OFFICIAL_TEMPLATES)) {
    for (const lang of ["en", "fr"]) assert.ok(t[lang]?.[0] && t[lang]?.[1], `${id} ${lang}`);
    if (t.source !== "brfr") assert.ok(t.de, `${id} de`);
    if (t.source === "en16931" || t.source === "peppol") assert.ok(t.nl, `${id} nl`);
    // Our own in-house ids keep their own templates; the two catalogs never share an id.
    assert.equal(TEMPLATES[id], undefined, id);
  }
});

const coFinding = {
  rule: "BR-CO-15",
  message: "[BR-CO-15]-Invoice total amount with VAT (BT-112) = Invoice total amount without VAT (BT-109) + Invoice total VAT amount (BT-110).",
  fix: "",
};

test("BR-CO-15 in German: the rule page's text, no model, linked to the German page", async () => {
  let called = 0;
  const llm = { complete: async () => { called++; return { data: { title: "x", action: "y" } }; } };
  const [f] = await explainFindings([coFinding], { lang: "de", llm });
  assert.equal(called, 0, "no model call for a rule we have text for");
  assert.equal(f.explanation.source, "template");
  assert.equal(f.explanation.title, OFFICIAL_TEMPLATES["BR-CO-15"].de[0]);
  assert.equal(f.explanation.action, OFFICIAL_TEMPLATES["BR-CO-15"].de[1]);
  assert.equal(f.explanation.notice, OFFICIAL_NOTICE.de);
  assert.equal(f.explanation.url, "https://marisstella.app/einvoice-preflight/rules/de/br-co-15");
  assert.equal(f.message, coFinding.message, "the checker's own message is kept beside it");
});

// BR-CO-21..24 repeat BR-33/38/42/44's test on the same context, so a file that fails one fails
// both. Checked here against the official rule sets the checker runs, not taken on trust.
test("each twin has its page rule's context and test in the official UBL and CII rule sets", () => {
  for (const set of ["en16931-ubl", "en16931-cii", "en16931-1.3.8-ubl"]) {
    const plain = JSON.parse(readFileSync(new URL(`../plain/${set}.json`, import.meta.url), "utf8"));
    /** @type {Map<string, string>} */
    const where = new Map();
    for (const p of plain.patterns) for (const r of p.rules) for (const c of r.checks) where.set(c.id, `${r.context} :: ${c.test}`);
    for (const [twin, page] of Object.entries(TWINS)) {
      assert.ok(where.get(twin), `${twin} in ${set}`);
      assert.equal(where.get(twin), where.get(page), `${twin} and ${page} in ${set}`);
    }
  }
});

test("BR-CO-21 gets its own page's text and link", async () => {
  const [f] = await explainFindings([{ rule: "BR-CO-21", message: "[BR-CO-21]-Each Document level allowance (BG-20) shall contain a Document level allowance reason (BT-97) or a Document level allowance reason code (BT-98), or both.", fix: "" }], { lang: "fr", llm: null });
  assert.equal(f.explanation.source, "template");
  assert.equal(OFFICIAL_TEMPLATES["BR-CO-21"].page, undefined);
  assert.deepEqual([f.explanation.title, f.explanation.action], OFFICIAL_TEMPLATES["BR-CO-21"].fr);
  assert.equal(f.explanation.url, "https://marisstella.app/einvoice-preflight/rules/fr/br-co-21");
});

test("each twin's page names the twin in every language", { skip: !existsSync(DATA_DIR) && "free edition not in this checkout" }, () => {
  const page = JSON.parse(readFileSync(`${DATA_DIR}/en16931-d.json`, "utf8"));
  for (const [twin, id] of Object.entries(TWINS)) {
    const e = page.find((/** @type {any} */ x) => x.id === id);
    for (const lang of ["en", "de", "fr", "nl"]) assert.match(e[lang].meaning, new RegExp(twin), `${id} ${lang} names ${twin}`);
  }
});

test("Dutch gets Dutch for EN 16931 rules and English, marked, for the German-only BR-DE rules", async () => {
  const [co, de] = await explainFindings([coFinding, { rule: "BR-DE-15", message: "Das Element Buyer reference (BT-10) muss übermittelt werden.", fix: "" }], { lang: "nl" });
  assert.equal(co.explanation.title, OFFICIAL_TEMPLATES["BR-CO-15"].nl[0]);
  assert.match(co.explanation.url, /\/rules\/nl\/br-co-15$/);
  assert.equal(de.explanation.title, OFFICIAL_TEMPLATES["BR-DE-15"].en[0]);
  assert.ok(de.explanation.notice.includes(ENGLISH_ONLY_NOTICE.nl));
  assert.match(de.explanation.url, /\/rules\/en\/br-de-15$/);
});

test("Polish readers get the English page text with both notices; BR-FR in German falls back to English", async () => {
  const [pl] = await explainFindings([coFinding], { lang: "pl" });
  assert.equal(pl.explanation.title, OFFICIAL_TEMPLATES["BR-CO-15"].en[0]);
  assert.equal(pl.explanation.notice, `${OFFICIAL_NOTICE.pl} ${ENGLISH_ONLY_NOTICE.pl}`);
  const [fr] = await explainFindings([{ rule: "BR-FR-02", message: "m", fix: "" }], { lang: "de" });
  assert.equal(fr.explanation.title, OFFICIAL_TEMPLATES["BR-FR-02"].en[0]);
  assert.match(fr.explanation.url, /\/rules\/en\/br-fr-02$/);
});

test("an official id with no page still goes to the model, then the checker; a German KoSIT message is not called English", async () => {
  const [other] = await explainFindings([{ rule: "BR-CL-99", message: "Some code list rule.", fix: "" }], { lang: "de" });
  assert.equal(other.explanation.source, "checker");
  assert.equal(other.explanation.notice, CHECKER_NOTICE.de);
  assert.equal(other.explanation.url, undefined);
  const [kosit] = await explainFindings([{ rule: "BR-DE-99", message: "Das Element X muss übermittelt werden.", fix: "" }], { lang: "de" });
  assert.equal(kosit.explanation.notice, CHECKER_NOTICE_ORIGINAL.de);
  assert.ok(!kosit.explanation.notice.includes("Englisch"));
  // Prototype keys are not rule ids.
  const [proto] = await explainFindings([{ rule: "constructor", message: "m", fix: "" }], { lang: "en" });
  assert.equal(proto.explanation.source, "checker");
});

test("the workspace and the printable view show the link, and only to the rule pages", async () => {
  const [f] = await explainFindings([coFinding], { lang: "fr" });
  const s = summarizeResult({ file: "a.xml", status: "fail", findings: [f] });
  assert.equal(s.rows[0].url, "https://marisstella.app/einvoice-preflight/rules/fr/br-co-15");
  assert.equal(safeRuleUrl("javascript:alert(1)"), "");
  assert.equal(safeRuleUrl("https://marisstella.app.evil.example/einvoice-preflight/rules/fr/x"), "");
  assert.equal(summarizeResult({ findings: [{ ...f, explanation: { ...f.explanation, url: "https://evil.example/" } }] }).rows[0].url, "");
  const html = renderInvoiceView({ invoice_number: "1", lines: [], totals: {} }, { status: "fail", findings: [{ ...f, path: "/x" }] }, { lang: "fr" });
  assert.ok(html.includes('href="https://marisstella.app/einvoice-preflight/rules/fr/br-co-15"'));
  assert.ok(html.includes("Explication complète de cette règle"));
  const bad = renderInvoiceView({ invoice_number: "1", lines: [], totals: {} }, { status: "fail", findings: [{ ...f, path: "/x", explanation: { ...f.explanation, url: "javascript:alert(1)" } }] }, { lang: "fr" });
  assert.ok(!bad.includes("javascript:"));
});
