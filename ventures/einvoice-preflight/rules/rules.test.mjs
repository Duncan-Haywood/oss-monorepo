import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { LANGS, REQUIRED_LANGS, SOURCES, langsOf, loadRules, official, officialChecks, renderAll, renderPagesModule, slugOf } from "./build.mjs";

/** XML with its comments removed, repeated until nothing changes. */
function withoutComments(x) {
  let out = x;
  let prev;
  do { prev = out; out = out.replace(/<!--[\s\S]*?--!?>/g, ""); } while (out !== prev);
  return out;
}

const here = new URL("./", import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL("../plain/manifest.json", import.meta.url), "utf8"));
const rules = loadRules();

test("every cited source version is the one the compiled rule sets were built from", () => {
  for (const [key, src] of Object.entries(SOURCES)) {
    for (const set of src.sets) {
      assert.equal(manifest.sets[set]?.commit, src.commit, `${key}: plain/${set}.json was rebuilt from another commit; update SOURCES.${key} (version, url, commit) in rules/build.mjs`);
    }
  }
});

test("every rule id exists in the official rule set version its page cites", () => {
  const missing = rules.filter((r) => !Object.hasOwn(SOURCES, r.source) || !SOURCES[r.source].sets.some((set) => officialChecks(set).has(r.id)));
  assert.deepEqual(missing.map((r) => `${r.id} (${r.source}, ${r.file})`), []);
});

test("covers the whole BR-DE set and at least 30 EN 16931 / Peppol rules", () => {
  const ids = new Set(rules.map((r) => r.id));
  const brde = new Set();
  for (const set of SOURCES.xrechnung.sets) for (const id of officialChecks(set).keys()) if (id.startsWith("BR-DE-")) brde.add(id);
  assert.ok(brde.size >= 35, `expected the XRechnung set to have many BR-DE rules, found ${brde.size}`);
  assert.deepEqual([...brde].filter((id) => !ids.has(id)).sort(), []);
  assert.ok(rules.filter((r) => r.source !== "xrechnung").length >= 30);
  assert.equal(ids.size, rules.length, "a rule id is listed twice");
});

test("every rule has a complete explanation in English, German and French, and in Dutch outside XRechnung", () => {
  for (const r of rules) {
    assert.ok(Array.isArray(r.terms), `${r.id}: terms`);
    // Belgian and Dutch readers hit the EN 16931 and Peppol rules; BR-DE rules are German-only.
    if (r.source !== "xrechnung") assert.ok(r.nl, `${r.id}: no nl (every EN 16931 and Peppol rule is explained in Dutch)`);
    for (const k of Object.keys(r)) if (r[k]?.title !== undefined) assert.ok(LANGS.includes(k), `${r.id}: language ${k} is not in LANGS`);
    for (const lang of langsOf(r)) {
      const c = r[lang];
      assert.ok(c, `${r.id}: no ${lang}`);
      for (const k of ["title", "meaning"]) assert.ok(typeof c[k] === "string" && c[k].trim().length > 5, `${r.id}/${lang}: ${k}`);
      assert.ok(!c.title.includes(r.id), `${r.id}/${lang}: the title must not repeat the id`);
      for (const k of ["causes", "fix"]) assert.ok(Array.isArray(c[k]) && c[k].length >= 2 && c[k].length <= 5 && c[k].every((x) => x.trim()), `${r.id}/${lang}: ${k}`);
    }
    // The three languages are not copies of each other.
    assert.notEqual(r.en.meaning, r.de.meaning, `${r.id}: German meaning is the English one`);
    assert.notEqual(r.en.meaning, r.fr.meaning, `${r.id}: French meaning is the English one`);
    if (r.nl) {
      assert.notEqual(r.en.meaning, r.nl.meaning, `${r.id}: Dutch meaning is the English one`);
      assert.equal(r.nl.causes.length, r.en.causes.length, `${r.id}: Dutch causes differ in number from the English`);
      assert.equal(r.nl.fix.length, r.en.fix.length, `${r.id}: Dutch fix steps differ in number from the English`);
      // The same facts: every business term, rule id, code value and amount in the English text is in the Dutch.
      const facts = (c) => new Set([c.meaning, ...c.causes, ...c.fix].join(" ").match(/\b(BT|BG)-\d+\b|\b(BR|PEPPOL)-[A-Z0-9-]+\d\b|\b(?:cbc|cac|ram|rsm):[A-Za-z]+|urn:[^\s,;)]+[^\s,;).]|\d+\.\d\d\b/g) || []);
      // Dutch prose writes 1,00 where the English writes 1.00; the amount is the same.
      const nlFacts = new Set([...facts(r.nl)].concat([r.nl.meaning, ...r.nl.causes, ...r.nl.fix].join(" ").match(/\b\d+,\d\d\b/g)?.map((x) => x.replace(",", ".")) || []));
      for (const f of facts(r.en)) assert.ok(nlFacts.has(f), `${r.id}: "${f}" is in the English explanation but not the Dutch`);
    }
  }
});

/** Strict-enough well-formedness for a fragment: balanced tags, quoted attributes, no bare & or <. */
function wellFormed(xml) {
  const stack = [];
  const tokens = xml.match(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g) || [];
  for (const tok of tokens) {
    if (tok.startsWith("<!--")) continue;
    if (tok.startsWith("<")) {
      const m = tok.match(/^<(\/?)([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)((?:\s+[\w.:-]+="[^"<]*")*)\s*(\/?)>$/);
      if (!m) return `bad tag ${tok}`;
      const [, close, name, attrs, self] = m;
      if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(attrs)) return `bare & in ${tok}`;
      if (close) { if (stack.pop() !== name) return `unbalanced </${name}>`; }
      else if (!self) stack.push(name);
    } else if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(tok)) return `bare & in text "${tok.trim().slice(0, 40)}"`;
  }
  return stack.length ? `unclosed <${stack.at(-1)}>` : null;
}

test("every XML snippet is a well-formed fragment in the syntax it is labelled", () => {
  assert.equal(wellFormed("<a><b>x</a>"), "unbalanced </a>");
  assert.equal(wellFormed("<a>R&D</a>"), 'bare & in text "R&D"');
  for (const r of rules) {
    assert.ok(r.ubl || r.cii, `${r.id}: no snippet`);
    for (const x of [r.ubl, r.cii].filter(Boolean)) assert.doesNotMatch(withoutComments(x), /\.\.\.|…/, `${r.id}: an elision outside a comment would be copied into a file`);
    if (r.ubl) {
      assert.equal(wellFormed(r.ubl), null, `${r.id} UBL`);
      assert.ok(/<(cbc|cac):/.test(r.ubl) && !/<(ram|rsm|udt):/.test(r.ubl), `${r.id}: UBL snippet uses CII prefixes`);
    }
    if (r.cii) {
      assert.equal(wellFormed(r.cii), null, `${r.id} CII`);
      assert.ok(/<(ram|rsm):/.test(r.cii) && !/<(cbc|cac):/.test(r.cii), `${r.id}: CII snippet uses UBL prefixes`);
    }
  }
});

const pages = renderAll();

test("the committed pages are what rules/build.mjs writes (run `node rules/build.mjs`)", () => {
  for (const [p, html] of pages) assert.equal(fs.readFileSync(new URL(p, here), "utf8"), html, p);
  for (const lang of LANGS) {
    const onDisk = fs.readdirSync(new URL(`${lang}/`, here)).filter((f) => f.endsWith(".html")).length;
    assert.equal(onDisk, rules.filter((r) => langsOf(r).includes(lang)).length + 1, `${lang}/ holds a page no rule writes`);
  }
  assert.ok(rules.filter((r) => langsOf(r).includes("nl")).length >= 30, "at least 30 rules in Dutch");
});

test("each page quotes the official message, cites and links its source, links the checker and early access, and carries the disclaimer", () => {
  for (const r of rules) {
    const off = official(r);
    assert.ok(off.messages.length && off.syntaxes.length && off.flag, r.id);
    for (const lang of langsOf(r)) {
      const html = pages.find(([p]) => p === `${lang}/${slugOf(r.id)}.html`)[1];
      const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      for (const m of off.messages) assert.ok(html.includes(esc(m)), `${r.id}/${lang}: official message`);
      assert.ok(html.includes(SOURCES[r.source].url) && html.includes(SOURCES[r.source].version), `${r.id}/${lang}: source`);
      assert.ok(html.includes('href="../../index.html"'), `${r.id}/${lang}: checker link`);
      assert.ok(html.includes("industries/eu-e-invoicing/"), `${r.id}/${lang}: early access link`);
      assert.match(html, /(Not tax or legal advice|Keine Steuer- oder Rechtsberatung|Ni conseil fiscal|Geen fiscaal of juridisch advies)/);
      assert.match(html, /(early access|früher Zugang|accès anticipé|vroege toegang)/i);
      assert.match(html, /FSL-1\.1-MIT/, `${r.id}/${lang}: the licence line names the venture's licence`);
      assert.match(html, new RegExp(`<html lang="${lang}">`));
      for (const l of LANGS) {
        const alt = html.includes(`hreflang="${l}" href="https://example.invalid/einvoice-preflight/rules/${l}/${slugOf(r.id)}"`);
        // An alternate for every language the rule has, and none pointing at a page that is not written.
        assert.equal(alt, langsOf(r).includes(l), `${r.id}/${lang}: hreflang ${l}`);
      }
      assert.doesNotMatch(html, /[$€]\s?\d/, `${r.id}/${lang}: no price claims`);
    }
  }
});

test("titles fit in 70 characters and FAQ markup matches the visible questions", () => {
  for (const [p, html] of pages) {
    const title = html.match(/<title>([^<]*)<\/title>/)[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    assert.ok([...title].length <= 70, `${p}: ${title}`);
    const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
    if (!ld) { assert.equal(p, "index.html"); continue; }
    for (const q of JSON.parse(ld[1]).mainEntity) assert.ok(html.includes(`<h2>${q.name.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}</h2>`), `${p}: ${q.name}`);
  }
});

test("every rule page's title names the rule's own explanation, never a generic fallback", () => {
  // Before 2026-11-28 a title over 70 characters became "<id>: XRechnung explained" on 94 pages.
  for (const r of rules) for (const lang of langsOf(r)) {
    const html = fs.readFileSync(new URL(`${lang}/${slugOf(r.id)}.html`, here), "utf8");
    const title = html.match(/<title>([^<]*)<\/title>/)[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    const first = r[lang].title.split(/\s+/).slice(0, 2).join(" ");
    assert.ok(title.startsWith(`${r.id}: ${first}`), `${lang}/${slugOf(r.id)}: "${title}" does not start with its own title`);
  }
});

// The corrected XML is checked against the official rules themselves, where the engine is
// installed (`npm i --no-save slimdom fontoxpath`; plain-schematron.test.mjs skips the same way).
// examples/ubl-invoice.xml is an XRechnung invoice that fails BR-DE-2 (no seller contact) and
// BR-DE-9 (no buyer post code); putting our snippets into it must silence those rules, and the
// BR-DE-18 Skonto lines must pass where the two usual mistakes fail.
const { runPlain, plainAvailable } = await import("../plain-node.mjs");
const engine = plainAvailable() ? false : "npm i --no-save slimdom fontoxpath (rules are in ../plain/)";
const byId = new Map(rules.map((r) => [r.id, r]));
const example = fs.readFileSync(new URL("../examples/ubl-invoice.xml", import.meta.url), "utf8");
const fired = async (xml) => (await runPlain(xml)).findings.map((f) => f.rule);
const part = (xml, tag) => xml.match(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`))[0];

test("the BR-DE-2 and BR-DE-9 snippets, put into a failing invoice, pass the official XRechnung rules", { skip: engine }, async () => {
  const before = await fired(example);
  assert.ok(before.includes("BR-DE-2") && before.includes("BR-DE-9"), before.join(","));
  const fixed = example
    .replace("</cac:PartyLegalEntity>\n    </cac:Party>\n  </cac:AccountingSupplierParty>", `</cac:PartyLegalEntity>\n${part(byId.get("BR-DE-2").ubl, "cac:Contact")}\n    </cac:Party>\n  </cac:AccountingSupplierParty>`)
    .replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cac:PostalAddress>[\s\S]*?<\/cac:PostalAddress>/, (_, head) => head + part(byId.get("BR-DE-9").ubl, "cac:PostalAddress"));
  const after = await fired(fixed);
  for (const id of ["BR-DE-2", "BR-DE-5", "BR-DE-6", "BR-DE-7", "BR-DE-9", "BR-DE-27", "BR-DE-28"]) assert.ok(!after.includes(id), `${id} still fires: ${after.join(",")}`);
});

test("the BR-DE-18 Skonto snippet passes; no trailing line break or a decimal comma fails", { skip: engine }, async () => {
  const terms = (t) => example.replace(/<cac:PaymentTerms>[\s\S]*?<\/cac:PaymentTerms>/, t);
  assert.ok(!(await fired(terms(byId.get("BR-DE-18").ubl))).includes("BR-DE-18"));
  assert.ok((await fired(terms("<cac:PaymentTerms><cbc:Note>#SKONTO#TAGE=14#PROZENT=2.00#</cbc:Note></cac:PaymentTerms>"))).includes("BR-DE-18"));
  assert.ok((await fired(terms("<cac:PaymentTerms><cbc:Note>#SKONTO#TAGE=14#PROZENT=2,00#\n</cbc:Note></cac:PaymentTerms>"))).includes("BR-DE-18"));
});

test("rules/pages.mjs lists every rule page, and the checker links findings through it", async () => {
  assert.equal(fs.readFileSync(new URL("pages.mjs", here), "utf8"), renderPagesModule(rules), "run `node rules/build.mjs`");
  const { rulePage } = await import("./pages.mjs");
  for (const r of rules) for (const lang of langsOf(r)) assert.ok(fs.existsSync(new URL(`../${rulePage(r.id, lang)}`, here)), `${r.id}/${lang}`);
  assert.equal(rulePage("BR-DE-15", "nl"), "rules/en/br-de-15.html", "a language a rule lacks falls back to English");
  assert.equal(rulePage("INV-001"), null);
  const page = fs.readFileSync(new URL("../index.html", here), "utf8");
  assert.match(page, /import\("\.\/rules\/pages\.mjs"\)/);
  assert.match(page, /rulePage\(error\.rule\)/);
});
