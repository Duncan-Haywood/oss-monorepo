import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { LANGS, REQUIRED_LANGS, SOURCES, brfrCode, langsOf, loadRules, official, officialChecks, renderAll, renderPagesModule, slugOf } from "./build.mjs";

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
    if (r.source === "en16931" || r.source === "peppol") assert.ok(r.nl, `${r.id}: no nl (every EN 16931 and Peppol rule is explained in Dutch)`);
    for (const k of Object.keys(r)) if (r[k]?.title !== undefined) assert.ok(LANGS.includes(k), `${r.id}: language ${k} is not in LANGS`);
    for (const lang of langsOf(r)) {
      const c = r[lang];
      assert.ok(c, `${r.id}: no ${lang}`);
      for (const k of ["title", "meaning"]) assert.ok(typeof c[k] === "string" && c[k].trim().length > 5, `${r.id}/${lang}: ${k}`);
      assert.ok(!c.title.includes(r.id), `${r.id}/${lang}: the title must not repeat the id`);
      for (const k of ["causes", "fix"]) assert.ok(Array.isArray(c[k]) && c[k].length >= 2 && c[k].length <= 5 && c[k].every((x) => x.trim()), `${r.id}/${lang}: ${k}`);
    }
    // The three languages are not copies of each other.
    if (r.de) assert.notEqual(r.en.meaning, r.de.meaning, `${r.id}: German meaning is the English one`);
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
      assert.ok(html.includes(`href="../../index.html${SOURCES[r.source].checker || ""}"`), `${r.id}/${lang}: checker link`);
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
// The shipped example is complete since 2026-12-01 (it passes KoSIT's rules); these tests start from
// it as it was before, without the seller contact, the buyer's street and post code and the delivery.
const example = fs.readFileSync(new URL("../examples/ubl-invoice.xml", import.meta.url), "utf8")
  .replace(/\n      <cac:Contact>[\s\S]*?<\/cac:Contact>/, "")
  .replace("        <cbc:StreetName>Hafenstrasse 5</cbc:StreetName>\n", "")
  .replace("        <cbc:PostalZone>20457</cbc:PostalZone>\n", "")
  .replace("  <cac:Delivery><cbc:ActualDeliveryDate>2026-08-21</cbc:ActualDeliveryDate></cac:Delivery>\n\n", "");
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

// France's BR-FR rules (FNFE-MPE 1.4.0.04): a page per rule code, in English and French.
test("BR-FR pages: one per rule code, English and French, the checker opened with the French rules", async () => {
  const brfr = rules.filter((r) => r.source === "brfr");
  assert.ok(brfr.length >= 12, `${brfr.length} BR-FR rules`);
  for (const r of brfr) {
    assert.deepEqual(langsOf(r), ["en", "fr"], r.id);
    const off = official(r);
    assert.deepEqual(off.syntaxes, ["UBL", "CII"], `${r.id}: the French rules exist in both syntaxes`);
    assert.equal(off.flag, "fatal", r.id);
    const en = fs.readFileSync(new URL(`en/${slugOf(r.id)}.html`, here), "utf8");
    // FNFE's French message is quoted as the official text; the English page adds our translation.
    assert.match(en, /<blockquote lang="fr">/, r.id);
    assert.match(en, /English translation \(ours, not FNFE-MPE's\)/, r.id);
    assert.match(en, /href="\.\.\/\.\.\/index\.html\?profil=france#drop"/, r.id);
  }
  // One check's id and message disagree; the page goes by the message's code.
  const odd = officialChecks("cius-fr-ubl").get("BR-FR-15") || [];
  assert.ok(odd.some((c) => c.id === "BR-FR-08_BT-151-2"), "BR-FR-08_BT-151-2 is filed under BR-FR-15, as its message says");
  assert.ok(!(officialChecks("cius-fr-ubl").get("BR-FR-08") || []).some((c) => c.id === "BR-FR-08_BT-151-2"));
  assert.equal(brfrCode({ id: "x", text: "[BR-FR-02/BT-1 : unclosed" }), "BR-FR-02");
  assert.equal(brfrCode({ id: "x", text: "BR-FR-CO-04/BT-3 : CII head" }), "BR-FR-CO-04");
  // The checker reports the check id; pages.mjs sends it to the code's page.
  const { rulePage, ALIASES } = await import("./pages.mjs");
  assert.equal(rulePage("BR-FR-12_BT-49", "fr"), "rules/fr/br-fr-12.html");
  assert.equal(rulePage("BR-FR-05_BT-22_PMT", "fr"), "rules/fr/br-fr-05.html");
  assert.equal(rulePage("BR-FR-CO-04_BT-4"), "rules/en/br-fr-co-04.html");
  assert.equal(rulePage("BR-FR-12_BT-49", "de"), "rules/en/br-fr-12.html", "no German BR-FR page: English");
  assert.equal(rulePage("BR-FR-08_BT-151-2"), null, "BR-FR-15 has no page yet");
  assert.equal(rulePage("constructor"), null);
  assert.equal(rulePage("__proto__"), null);
  assert.ok(Object.keys(ALIASES).every((k) => k.startsWith("BR-FR-")));
});

// What the BR-FR pages say fires, and what they say passes, on FNFE's own example invoice
// (fixtures/fr-fnfe/uc1-en16931-ubl.xml) with one thing changed; the engine as above.
test("BR-FR pages' claims hold on FNFE's example invoice under the official French rules", { skip: engine }, async () => {
  const base = fs.readFileSync(new URL("../fixtures/fr-fnfe/uc1-en16931-ubl.xml", import.meta.url), "utf8").replace(/^\uFEFF/, "");
  const code = (id) => id.match(/^(BR-FR-(?:[A-Z]+-)?\d+)/)?.[1] || id;
  const fr = async (xml) => [...new Set((await runPlain(xml, { profile: "france" })).findings.filter((f) => f.source === "cius-fr-schematron").map((f) => code(f.rule)))].sort();
  const b2b = (x) => x.replace("<cbc:Note>#REG#", "<cbc:Note>#BAR#B2B</cbc:Note>\n<cbc:Note>#REG#");
  const buyerEndpoint = (x, v) => x.replace('<cbc:EndpointID schemeID="0225">200000008<', `<cbc:EndpointID ${v}<`);
  const notes = base.replace(/<cbc:Note>#(?:PMD|PMT|AAB)#[^<]*<\/cbc:Note>/g, "");
  assert.deepEqual(await fr(base), []);
  assert.deepEqual(await fr(notes), ["BR-FR-05"]);
  assert.deepEqual(await fr(notes.replace("<cbc:DocumentCurrencyCode>", `${byId.get("BR-FR-05").ubl}\n<cbc:DocumentCurrencyCode>`)), [], "the BR-FR-05 snippet passes");
  assert.deepEqual(await fr(base.replace("<cbc:ID>F202500003</cbc:ID>", "<cbc:ID>FA 2026.001</cbc:ID>")), ["BR-FR-01", "BR-FR-02"]);
  assert.deepEqual(await fr(base.replace("<cbc:ProfileID>S1<", "<cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0<")), ["BR-FR-08"]);
  // BR-FR-11 only with the BAR B2B note; BR-FR-21 then needs scheme 0225 and the buyer's SIREN first.
  const noSiren = (x) => x.replace('<cbc:CompanyID schemeID="0002">200000008</cbc:CompanyID>', "");
  assert.deepEqual(await fr(noSiren(base)), []);
  assert.deepEqual(await fr(noSiren(b2b(base))), ["BR-FR-11"]);
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="EM">ap@client.example')), ["BR-FR-21"]);
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="0225">100000009')), ["BR-FR-21"], "another company's SIREN");
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="0225">200000008_FACTURES')), [], "a suffix after the SIREN passes");
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="0225">20000000800013')), [], "the SIRET starts with the SIREN, so it passes");
  assert.deepEqual(await fr(base.replace(/<cbc:EndpointID schemeID="0225">200000008<\/cbc:EndpointID>/, "")), ["BR-FR-12"]);
  // BR-FR-CO-07: a due date before the invoice date, except on an already-paid framework (then CO-09's terms).
  const early = base.replace("<cbc:DueDate>2025-07-31<", "<cbc:DueDate>2025-06-30<");
  assert.deepEqual(await fr(early), ["BR-FR-CO-07"]);
  assert.deepEqual(await fr(early.replace("<cbc:ProfileID>S1<", "<cbc:ProfileID>S2<")), ["BR-FR-CO-09"]);
  assert.deepEqual(await fr(base.replace("<cbc:InvoiceTypeCode>380<", "<cbc:InvoiceTypeCode>384<")), ["BR-FR-CO-04"]);
});

// BR-TMP and BR-DEX pages (2026-11-29): what each page says fires, and what it says passes, on the
// XRechnung example invoices with one thing changed, under the official rules (engine as above).
test("BR-TMP and BR-DEX pages' claims hold under the official XRechnung rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const EXT = `${XR}#conformant#urn:xeinkauf.de:kosit:extension:xrechnung_3.0`;
  const CVD = `${XR}#compliant#urn:xeinkauf.de:kosit:xrechnung:cvd_0.9`;
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8").replace("<ram:ID>urn:cen.eu:en16931:2017</ram:ID>", `<ram:ID>${XR}</ram:ID>`);
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const has = async (xml, id) => (await hits(xml)).has(id);
  const ublDoc = (inner) => example.replace("<cac:AccountingSupplierParty>", `${inner}\n  <cac:AccountingSupplierParty>`);
  const ciiDoc = (inner) => cii.replace("</ram:BuyerTradeParty>", `</ram:BuyerTradeParty>\n${inner}`);
  const uri = (u) => ublDoc(`<cac:AdditionalDocumentReference><cbc:ID>LS-1</cbc:ID><cac:Attachment><cac:ExternalReference><cbc:URI>${u}</cbc:URI></cac:ExternalReference></cac:Attachment></cac:AdditionalDocumentReference>`);
  // BR-TMP-2: a scheme and a colon; the page's snippets pass in both syntaxes.
  assert.ok(!(await has(ublDoc(byId.get("BR-TMP-2").ubl), "BR-TMP-2")));
  assert.ok(!(await has(ciiDoc(byId.get("BR-TMP-2").cii), "BR-TMP-2")));
  for (const u of ["ftp://example.com/x", "urn:isbn:123"]) assert.ok(!(await has(uri(u), "BR-TMP-2")), u);
  for (const u of ["www.example.com/x.pdf", "//example.com/x", "C:\\Belege\\x.pdf", " https://example.com/x", ""]) assert.ok(await has(uri(u), "BR-TMP-2"), JSON.stringify(u));
  assert.ok(await has(ublDoc("<cac:AdditionalDocumentReference><cbc:ID>LS-1</cbc:ID><cac:Attachment><cac:ExternalReference/></cac:Attachment></cac:AdditionalDocumentReference>"), "BR-TMP-2"), "no URI at all");
  assert.ok(!(await has(ciiDoc("<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>A</ram:IssuerAssignedID><ram:URIID>www.example.com/x</ram:URIID><ram:TypeCode>130</ram:TypeCode></ram:AdditionalReferencedDocument>"), "BR-TMP-2")), "CII: only type 916");
  // BR-TMP-3: compared as written; a unit code only on the net price passes; one base quantity passes.
  const price = (g, n) => cii.replace("<ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount></ram:NetPriceProductTradePrice>", `<ram:GrossPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${g}</ram:GrossPriceProductTradePrice><ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${n}</ram:NetPriceProductTradePrice>`);
  const bq = (q, u = "H87") => `<ram:BasisQuantity${u ? ` unitCode="${u}"` : ""}>${q}</ram:BasisQuantity>`;
  assert.ok(!(await has(cii.replace(/<ram:SpecifiedLineTradeAgreement>[\s\S]*?<\/ram:SpecifiedLineTradeAgreement>/, byId.get("BR-TMP-3").cii), "BR-TMP-3")), "the snippet passes");
  assert.ok(await has(price(bq("1"), bq("1.0")), "BR-TMP-3"), "1 and 1.0 differ");
  assert.ok(await has(price(bq("1", "C62"), bq("1")), "BR-TMP-3"), "different unit codes");
  assert.ok(!(await has(price(bq("1", ""), bq("1")), "BR-TMP-3")), "a unit code on the net price only passes");
  assert.ok(!(await has(price("", bq("100")), "BR-TMP-3")), "no gross base quantity: the rule does not apply");
  // BR-TMP-4 and -5: warnings, with CII-SR-475 and -476 beside them; the snippets pass.
  const two = await hits(ciiDoc("<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>A</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode><ram:Name>x</ram:Name><ram:Name>y</ram:Name></ram:AdditionalReferencedDocument>"));
  assert.ok(two.has("BR-TMP-4") && two.has("CII-SR-475"), [...two].join(","));
  const pdf = '<ram:AttachmentBinaryObject mimeCode="application/pdf" filename="a.pdf">JVBERi0xLjcK</ram:AttachmentBinaryObject>';
  const twoFiles = await hits(ciiDoc(`<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>A</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode>${pdf}${pdf}</ram:AdditionalReferencedDocument>`));
  assert.ok(twoFiles.has("BR-TMP-5") && twoFiles.has("CII-SR-476"), [...twoFiles].join(","));
  for (const id of ["BR-TMP-4", "BR-TMP-5"]) {
    const got = await hits(ciiDoc(byId.get(id).cii));
    assert.ok(!got.has("BR-TMP-4") && !got.has("BR-TMP-5"), `${id} snippet: ${[...got].join(",")}`);
    assert.equal(official(byId.get(id)).flag, "warning", id);
  }
  // BR-TMP-6: time zone, time and German date warn; surrounding spaces do not.
  const issue = (v) => example.replace("<cbc:IssueDate>2026-08-24<", `<cbc:IssueDate>${v}<`);
  for (const v of ["2026-08-24+02:00", "2026-08-24Z", "2026-08-24T00:00:00", "24.08.2026"]) assert.ok(await has(issue(v), "BR-TMP-6"), v);
  assert.ok(!(await has(issue(" 2026-08-24 "), "BR-TMP-6")));
  // BR-TMP-7: any format but 102, or none, warns; hyphens under 102 also fail CII-DT-097.
  const due = (attr, v) => cii.replace('<udt:DateTimeString format="102">20260923', `<udt:DateTimeString${attr}>${v}`);
  for (const [a, v] of [[' format="610"', "202609"], [' format="616"', "202639"], ["", "20260923"]]) assert.ok(await has(due(a, v), "BR-TMP-7"), `${a} ${v}`);
  const dashes = await hits(due(' format="102"', "2026-09-23"));
  assert.ok(dashes.has("BR-TMP-7") && dashes.has("CII-DT-097"), [...dashes].join(","));
  // BR-TMP-CVD-01: only in the CVD extension; CVD and HS pass, lower case and unknown schemes fail.
  const cvd = (l, id = CVD) => example.replace(`${XR}<`, `${id}<`).replace("<cbc:Name>Consulting</cbc:Name>", `<cbc:Name>Consulting</cbc:Name><cac:CommodityClassification><cbc:ItemClassificationCode listID="${l}">M3</cbc:ItemClassificationCode></cac:CommodityClassification>`);
  for (const l of ["CVD", "HS"]) assert.ok(!(await has(cvd(l), "BR-TMP-CVD-01")), l);
  for (const l of ["cvd", "XYZ"]) assert.ok(await has(cvd(l), "BR-TMP-CVD-01"), l);
  assert.ok(!(await has(cvd("XYZ", XR), "BR-TMP-CVD-01")), "not outside the CVD extension");
  // BR-DEX-01: only in the extension; image/jpg and text/xml fail; application/xml passes it but not BR-CL-24.
  const att = (m, id = EXT) => ublDoc(`<cac:AdditionalDocumentReference><cbc:ID>A</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="${m}" filename="x">QUJD</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>`).replace(`${XR}<`, `${id}<`);
  for (const m of ["image/jpg", "text/xml", "application/octet-stream", "text/plain"]) assert.ok(await has(att(m), "BR-DEX-01"), m);
  assert.ok(!(await has(att("image/jpg", XR), "BR-DEX-01")), "not outside the extension");
  const xml = await hits(att("application/xml"));
  assert.ok(!xml.has("BR-DEX-01") && xml.has("BR-CL-24"), [...xml].join(","));
  const snip = await hits(ublDoc(byId.get("BR-DEX-01").ubl).replace(`${XR}<`, `${EXT}<`));
  assert.ok(!snip.has("BR-DEX-01") && !snip.has("BR-CL-24"), [...snip].join(","));
  // BR-DEX-09: the page's example (398.50 - 98.50 + 50.00 = 350.00) passes it, and BR-CO-16 then fires.
  const ext = example.replace(`${XR}<`, `${EXT}<`);
  const tpp = byId.get("BR-DEX-09").ubl.match(/<cac:PrepaidPayment>[\s\S]*?<\/cac:PrepaidPayment>/)[0];
  const withTpp = (payable) => ext.replace("<cac:LegalMonetaryTotal>", `${tpp}\n  <cac:LegalMonetaryTotal>`).replace(">300.00</cbc:PayableAmount>", `>${payable}</cbc:PayableAmount>`);
  const ok = await hits(withTpp("350.00"));
  assert.ok(!ok.has("BR-DEX-09") && ok.has("BR-CO-16"), [...ok].join(","));
  assert.ok(await has(withTpp("300.00"), "BR-DEX-09"), "without the third-party payment the due is short");
  // BR-DEX-15: ParentLineID in an extension CII file; a plain XRechnung CII gets CII-SR-036 only.
  const parent = (x) => x.replace("<ram:LineID>1</ram:LineID>", "<ram:LineID>1</ram:LineID><ram:ParentLineID>0</ram:ParentLineID>");
  assert.ok(await has(parent(cii.replace(`${XR}<`, `${EXT}<`)), "BR-DEX-15"));
  const plain = await hits(parent(cii));
  assert.ok(!plain.has("BR-DEX-15") && plain.has("CII-SR-036"), [...plain].join(","));
});

// Peppol batch 2 (2026-11-30, data/peppol-b.json): every claim the pages make about what fires and
// what passes, on the example invoices made Peppol BIS (and Belgian, for the UBL one), under the
// official OpenPeppol rules (engine as above).
test("Peppol batch 2 pages' claims hold under the official Peppol rules", { skip: engine }, async () => {
  const PEPPOL = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const be = example.replace(`<cbc:CustomizationID>${XR}</cbc:CustomizationID>`, `<cbc:CustomizationID>${PEPPOL}</cbc:CustomizationID>\n  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>`)
    .replaceAll("<cbc:IdentificationCode>DE<", "<cbc:IdentificationCode>BE<");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8")
    .replace("<ram:ID>urn:cen.eu:en16931:2017</ram:ID>", `<ram:ID>${PEPPOL}</ram:ID>`)
    .replace("<rsm:ExchangedDocumentContext>", "<rsm:ExchangedDocumentContext><ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const has = async (xml, id) => (await hits(xml)).has(id);
  assert.deepEqual([...(await hits(be))], [], "the Belgian Peppol base invoice is clean");
  const peppolB = rules.filter((r) => r.file === "peppol-b.json").map((r) => r.id).sort();
  assert.deepEqual(peppolB, ["PEPPOL-COMMON-R043", "PEPPOL-EN16931-R002", "PEPPOL-EN16931-R040", "PEPPOL-EN16931-R041", "PEPPOL-EN16931-R042", "PEPPOL-EN16931-R044", "PEPPOL-EN16931-R061", "PEPPOL-EN16931-R110", "PEPPOL-EN16931-R111", "PEPPOL-EN16931-R130"]);

  // R002: UBL allows a second note only between two German parties; line notes do not count;
  // CII refuses two notes for every country, and one note with a subject code.
  const ublNotes = (n, x = be) => x.replace("<cbc:DocumentCurrencyCode>", `${n}\n  <cbc:DocumentCurrencyCode>`);
  assert.ok(await has(ublNotes("<cbc:Note>A</cbc:Note><cbc:Note>B</cbc:Note>"), "PEPPOL-EN16931-R002"));
  assert.ok(!(await has(ublNotes("<cbc:Note>A</cbc:Note><cbc:Note>B</cbc:Note>", be.replaceAll("<cbc:IdentificationCode>BE<", "<cbc:IdentificationCode>DE<")), "PEPPOL-EN16931-R002")), "two German parties");
  assert.ok(!(await has(ublNotes(byId.get("PEPPOL-EN16931-R002").ubl), "PEPPOL-EN16931-R002")), "the snippet's one note");
  assert.ok(!(await has(be.replace('<cbc:InvoicedQuantity unitCode="HUR">', '<cbc:Note>x</cbc:Note><cbc:InvoicedQuantity unitCode="HUR">').replace('<cbc:InvoicedQuantity unitCode="C62">', '<cbc:Note>y</cbc:Note><cbc:InvoicedQuantity unitCode="C62">'), "PEPPOL-EN16931-R002")), "line notes");
  const ciiNote = (n, x = cii) => x.replace("</ram:IssueDateTime>", `</ram:IssueDateTime>${n}`);
  const two = "<ram:IncludedNote><ram:Content>A</ram:Content></ram:IncludedNote><ram:IncludedNote><ram:Content>B</ram:Content></ram:IncludedNote>";
  assert.ok(await has(ciiNote(two), "PEPPOL-EN16931-R002"));
  assert.ok(await has(ciiNote(two, cii.replace("<ram:CountryID>FR</ram:CountryID>", "<ram:CountryID>DE</ram:CountryID>")), "PEPPOL-EN16931-R002"), "CII: no German exception");
  assert.ok(await has(ciiNote("<ram:IncludedNote><ram:Content>A</ram:Content><ram:SubjectCode>AAI</ram:SubjectCode></ram:IncludedNote>"), "PEPPOL-EN16931-R002"), "CII: one note with a subject code");
  const ciiSnippetNote = part(byId.get("PEPPOL-EN16931-R002").cii, "ram:IncludedNote");
  assert.ok(!(await has(ciiNote(ciiSnippetNote), "PEPPOL-EN16931-R002")), "the CII snippet's one note");

  // R040-R042 on a line allowance of the UBL invoice (line 1, 200.00) and a document allowance in CII.
  const lineAc = (pct, amt, base) => be.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReasonCode>95</cbc:AllowanceChargeReasonCode>${pct === null ? "" : `<cbc:MultiplierFactorNumeric>${pct}</cbc:MultiplierFactorNumeric>`}<cbc:Amount currencyID="EUR">${amt}</cbc:Amount>${base === null ? "" : `<cbc:BaseAmount currencyID="EUR">${base}</cbc:BaseAmount>`}</cac:AllowanceCharge>\n    <cac:Item>`);
  for (const amt of ["20.00", "20.02"]) assert.ok(!(await has(lineAc("10", amt, "200.00"), "PEPPOL-EN16931-R040")), amt);
  assert.ok(await has(lineAc("10", "20.03", "200.00"), "PEPPOL-EN16931-R040"), "over 0.02 off");
  assert.ok(await has(lineAc("0.1", "20.00", "200.00"), "PEPPOL-EN16931-R040"), "a fraction for a percentage");
  const only = await hits(lineAc(null, "20.00", null));
  assert.ok(!only.has("PEPPOL-EN16931-R040") && !only.has("PEPPOL-EN16931-R041") && !only.has("PEPPOL-EN16931-R042"), "the amount alone");
  assert.ok(await has(lineAc("10", "20.00", null), "PEPPOL-EN16931-R041"));
  assert.ok(await has(lineAc(null, "20.00", "200.00"), "PEPPOL-EN16931-R042"));
  const docAc = (inner) => cii.replace("<ram:ApplicableTradeTax>\n        <ram:CalculatedAmount>", `${inner}\n<ram:ApplicableTradeTax>\n        <ram:CalculatedAmount>`);
  const ac = (p, b, a = "25.00") => `<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator>${p === null ? "" : `<ram:CalculationPercent>${p}</ram:CalculationPercent>`}${b === null ? "" : `<ram:BasisAmount>${b}</ram:BasisAmount>`}<ram:ActualAmount>${a}</ram:ActualAmount><ram:Reason>Discount</ram:Reason><ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>AE</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>`;
  assert.ok(!(await has(docAc(ac("10", "250.00")), "PEPPOL-EN16931-R040")));
  assert.ok(await has(docAc(ac("10", "200.00")), "PEPPOL-EN16931-R040"));
  assert.ok(await has(docAc(ac("10", null)), "PEPPOL-EN16931-R041"));
  assert.ok(await has(docAc(ac(null, "250.00")), "PEPPOL-EN16931-R042"));

  // R044: a charge on the price, and False with a capital, fail; the snippet's price discount passes.
  const price = (inner) => be.replace('<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>', `<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount>${inner}</cac:Price>`);
  const priceAc = (ind, base) => `<cac:AllowanceCharge><cbc:ChargeIndicator>${ind}</cbc:ChargeIndicator><cbc:Amount currencyID="EUR">10.00</cbc:Amount><cbc:BaseAmount currencyID="EUR">${base}</cbc:BaseAmount></cac:AllowanceCharge>`;
  assert.ok(await has(price(priceAc("true", "90.00")), "PEPPOL-EN16931-R044"));
  assert.ok(await has(price(priceAc("False", "110.00")), "PEPPOL-EN16931-R044"));
  const snippetPrice = await hits(be.replace('<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>', byId.get("PEPPOL-EN16931-R044").ubl));
  assert.ok(!snippetPrice.has("PEPPOL-EN16931-R044") && !snippetPrice.has("PEPPOL-EN16931-R046"), [...snippetPrice].join(","));

  // R061: 49 and 59 need the mandate; an empty one is R008; the snippets pass (UBL and CII).
  const pm = (code, extra = "") => be.replace("<cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>", `<cbc:PaymentMeansCode>${code}</cbc:PaymentMeansCode>`).replace("<cac:PayeeFinancialAccount><cbc:ID>DE02120300000000202051</cbc:ID></cac:PayeeFinancialAccount>", extra);
  for (const code of ["49", "59"]) assert.ok(await has(pm(code), "PEPPOL-EN16931-R061"), code);
  const empty = await hits(pm("49", "<cac:PaymentMandate><cbc:ID/></cac:PaymentMandate>"));
  assert.ok(empty.has("PEPPOL-EN16931-R008"), [...empty].join(","));
  assert.ok(!(await has(be.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>/, byId.get("PEPPOL-EN16931-R061").ubl), "PEPPOL-EN16931-R061")), "UBL snippet");
  const ciiDd = cii.replace(/<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, part(byId.get("PEPPOL-EN16931-R061").cii, "ram:SpecifiedTradeSettlementPaymentMeans"));
  assert.ok(await has(ciiDd, "PEPPOL-EN16931-R061"), "CII without the mandate in the payment terms");
  assert.ok(!(await has(ciiDd.replace("<ram:DueDateDateTime>", "<ram:DirectDebitMandateID>MANDATE-0042</ram:DirectDebitMandateID><ram:DueDateDateTime>"), "PEPPOL-EN16931-R061")), "CII snippet");

  // R110/R111: one day outside fails; inside passes; no header start (end) means no check.
  const per = (h, l) => be.replace("<cac:AccountingSupplierParty>", `${h}\n  <cac:AccountingSupplierParty>`).replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>${l}`);
  const P = (s, e) => `<cac:InvoicePeriod>${s ? `<cbc:StartDate>${s}</cbc:StartDate>` : ""}${e ? `<cbc:EndDate>${e}</cbc:EndDate>` : ""}</cac:InvoicePeriod>`;
  const aug = P("2026-08-01", "2026-08-31");
  assert.ok(await has(per(aug, P("2026-07-31", "2026-08-31")), "PEPPOL-EN16931-R110"));
  assert.ok(await has(per(aug, P("2026-08-01", "2026-09-01")), "PEPPOL-EN16931-R111"));
  const inside = await hits(per(aug, P("2026-08-05", "2026-08-20")));
  assert.ok(!inside.has("PEPPOL-EN16931-R110") && !inside.has("PEPPOL-EN16931-R111"), [...inside].join(","));
  assert.ok(!(await has(per(P(null, "2026-08-31"), P("2026-07-01", "2026-08-20")), "PEPPOL-EN16931-R110")), "no header start");
  assert.ok(!(await has(per(P("2026-08-01", null), P("2026-08-05", "2026-09-20")), "PEPPOL-EN16931-R111")), "no header end");
  assert.ok(!(await has(per(part(byId.get("PEPPOL-EN16931-R111").ubl, "cac:InvoicePeriod"), P("2026-08-01", "2026-09-30")), "PEPPOL-EN16931-R111")), "the widened period");

  // R130: another unit on the base quantity fails, the same unit or none passes.
  assert.ok(await has(price('<cbc:BaseQuantity unitCode="C62">1</cbc:BaseQuantity>'), "PEPPOL-EN16931-R130"));
  for (const bq of ['<cbc:BaseQuantity unitCode="HUR">1</cbc:BaseQuantity>', "<cbc:BaseQuantity>1</cbc:BaseQuantity>"]) assert.ok(!(await has(price(bq), "PEPPOL-EN16931-R130")), bq);
  const ciiBq = (where, u) => cii.replace("<ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount></ram:NetPriceProductTradePrice>", `<ram:GrossPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${where === "gross" ? `<ram:BasisQuantity unitCode="${u}">1</ram:BasisQuantity>` : ""}</ram:GrossPriceProductTradePrice><ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${where === "net" ? `<ram:BasisQuantity unitCode="${u}">1</ram:BasisQuantity>` : ""}</ram:NetPriceProductTradePrice>`);
  for (const where of ["gross", "net"]) {
    assert.ok(await has(ciiBq(where, "C62"), "PEPPOL-EN16931-R130"), `CII ${where}`);
    assert.ok(!(await has(ciiBq(where, "HUR"), "PEPPOL-EN16931-R130")), `CII ${where} same unit`);
  }

  // PEPPOL-COMMON-R043: the page's passing and failing examples, in the buyer's endpoint and in CII.
  const ep = (v, s = "0208") => be.replace('<cbc:EndpointID schemeID="0088">4098765000003</cbc:EndpointID>', `<cbc:EndpointID schemeID="${s}">${v}</cbc:EndpointID>`);
  assert.ok(!(await has(ep("0123456749"), "PEPPOL-COMMON-R043")), "0123456749");
  for (const v of ["0123.456.749", "BE0123456749", "123456749", "0123456789"]) assert.ok(await has(ep(v), "PEPPOL-COMMON-R043"), v);
  assert.ok(!(await has(ep("BE0123456749", "9925"), "PEPPOL-COMMON-R043")), "the VAT number under 9925");
  assert.ok(!(await has(be.replace('<cbc:EndpointID schemeID="0088">4098765000003</cbc:EndpointID>', byId.get("PEPPOL-COMMON-R043").ubl), "PEPPOL-COMMON-R043")), "UBL snippet");
  const ciiEp = (v) => cii.replace("<ram:Name>Acheteur SARL</ram:Name>", `<ram:Name>Acheteur SARL</ram:Name><ram:URIUniversalCommunication><ram:URIID schemeID="0208">${v}</ram:URIID></ram:URIUniversalCommunication>`);
  assert.ok(await has(ciiEp("0123.456.749"), "PEPPOL-COMMON-R043"));
  assert.ok(!(await has(ciiEp("0123456749"), "PEPPOL-COMMON-R043")));
  // The check digits as the page states them: 97 - (01234567 mod 97) = 49.
  assert.equal(97 - (1234567 % 97), 49);
});

test("core-field pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  assert.deepEqual([...(await hits(ubl))], [], "the plain EN 16931 UBL base is clean");
  assert.deepEqual([...(await hits(cii))], [], "the CII base is clean");
  const coreC = rules.filter((r) => r.file === "en16931-c.json").map((r) => r.id).sort();
  assert.deepEqual(coreC, ["BR-01", "BR-02", "BR-03", "BR-04", "BR-05", "BR-06", "BR-07", "BR-08", "BR-09", "BR-10", "BR-11", "BR-12", "BR-13", "BR-14", "BR-15", "BR-21", "BR-22", "BR-23", "BR-24", "BR-25", "BR-26"]);
  // Each mutation fires its rule, and exactly the companions its page names.
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const sellerAddr = /<cac:PostalAddress>\s*<cbc:StreetName>[\s\S]*?<\/cac:PostalAddress>/;
  const buyerAddr = /<cac:PostalAddress>\s*<cbc:CityName>Hamburg[\s\S]*?<\/cac:PostalAddress>/;
  await expect(ubl.replace(/<cbc:CustomizationID>.*?<\/cbc:CustomizationID>/, "<cbc:CustomizationID> </cbc:CustomizationID>"), ["BR-01"], "BR-01: spaces only");
  await expect(ubl.replace("<cbc:ID>INV-2026-0042</cbc:ID>", "<cbc:ID></cbc:ID>"), ["BR-02"], "BR-02");
  await expect(ubl.replace("<cbc:IssueDate>2026-08-24</cbc:IssueDate>", ""), ["BR-03"], "BR-03");
  await expect(ubl.replace("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>", ""), ["BR-04"], "BR-04");
  await expect(ubl.replace("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>", ""), ["BR-05"], "BR-05");
  // BR-06 and BR-07 fire although cac:PartyName still names the party.
  const noSellerReg = ubl.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName></cac:PartyLegalEntity>", "");
  assert.match(noSellerReg, /<cac:PartyName><cbc:Name>Supplier GmbH<\/cbc:Name><\/cac:PartyName>/);
  await expect(noSellerReg, ["BR-06"], "BR-06 with PartyName present");
  await expect(ubl.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Customer AG</cbc:RegistrationName></cac:PartyLegalEntity>", ""), ["BR-07"], "BR-07 with PartyName present");
  // UBL: a missing address is BR-08 (BR-10) alone; CII adds BR-09 (BR-11).
  await expect(ubl.replace(sellerAddr, ""), ["BR-08"], "UBL BR-08 alone");
  await expect(ubl.replace(buyerAddr, ""), ["BR-10"], "UBL BR-10 alone");
  await expect(cii.replace("<ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>", ""), ["BR-08", "BR-09"], "CII BR-08 with BR-09");
  await expect(cii.replace("<ram:PostalTradeAddress><ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>", ""), ["BR-10", "BR-11"], "CII BR-10 with BR-11");
  await expect(ubl.replace("<cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country>\n      </cac:PostalAddress>\n      <cac:PartyTaxScheme>", "</cac:PostalAddress>\n      <cac:PartyTaxScheme>"), ["BR-09"], "BR-09");
  await expect(ubl.replace("<cbc:CityName>Hamburg</cbc:CityName>\n        <cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country>", "<cbc:CityName>Hamburg</cbc:CityName>"), ["BR-11"], "BR-11");
  // The snippets' addresses and countries put back make the file clean again.
  await expect(ubl.replace(sellerAddr, byId.get("BR-08").ubl), [], "BR-08 snippet");
  await expect(ubl.replace(buyerAddr, byId.get("BR-10").ubl), [], "BR-10 snippet");
  // CII BR-03 counts only a date with format="102".
  await expect(cii.replace('<udt:DateTimeString format="102">', "<udt:DateTimeString>"), ["BR-03"], "CII date without format");
  await expect(cii.replace(/<ram:IssueDateTime>[\s\S]*?<\/ram:IssueDateTime>/, byId.get("BR-03").cii), [], "BR-03 CII snippet");
  // Totals: each missing amount also breaks the sum rule its page names; a missing group is BR-CO-15 only.
  const tot = (el) => ubl.replace(new RegExp(`<cbc:${el} currencyID="EUR">[^<]*</cbc:${el}>`), "");
  await expect(tot("LineExtensionAmount"), ["BR-12", "BR-CO-10", "BR-CO-13"], "BR-12");
  await expect(tot("TaxExclusiveAmount"), ["BR-13", "BR-CO-13", "BR-CO-15"], "BR-13");
  await expect(tot("TaxInclusiveAmount"), ["BR-14", "BR-CO-15", "BR-CO-16"], "BR-14");
  await expect(tot("PayableAmount"), ["BR-15", "BR-CO-16"], "BR-15");
  await expect(ubl.replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, ""), ["BR-CO-15"], "no LegalMonetaryTotal: none of BR-12 to BR-15");
  await expect(cii.replace(/<ram:DuePayableAmount>.*?<\/ram:DuePayableAmount>/, ""), ["BR-15", "BR-CO-16"], "CII BR-15");
  // The totals snippet is the base invoice's totals with nothing prepaid.
  await expect(ubl.replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, byId.get("BR-12").ubl), [], "totals snippet");
  // Lines.
  const line1 = /<cac:InvoiceLine>\s*<cbc:ID>1<\/cbc:ID>[\s\S]*?<\/cac:InvoiceLine>/;
  await expect(ubl.replace("<cbc:ID>1</cbc:ID>\n    <cbc:InvoicedQuantity", "<cbc:ID></cbc:ID>\n    <cbc:InvoicedQuantity"), ["BR-21"], "BR-21");
  await expect(ubl.replace('<cbc:InvoicedQuantity unitCode="HUR">2</cbc:InvoicedQuantity>', ""), ["BR-22", "BR-23"], "BR-22 brings BR-23");
  await expect(ubl.replace('<cbc:InvoicedQuantity unitCode="HUR">2</cbc:InvoicedQuantity>', "<cbc:InvoicedQuantity>2</cbc:InvoicedQuantity>"), ["BR-23"], "BR-23");
  await expect(ubl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>', ""), ["BR-24", "BR-CO-10", "BR-S-08"], "BR-24 breaks BR-CO-10 and the VAT breakdown");
  await expect(ubl.replace("<cbc:Name>Consulting</cbc:Name>", "<cbc:Name> </cbc:Name>"), ["BR-25"], "BR-25: spaces only");
  await expect(ubl.replace('<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>', ""), ["BR-26", "BR-27"], "BR-26 brings BR-27");
  await expect(ubl.replace(line1, byId.get("BR-21").ubl), [], "line snippet");
  const ciiLine = /<ram:IncludedSupplyChainTradeLineItem>[\s\S]*?<\/ram:IncludedSupplyChainTradeLineItem>/;
  // The CII line snippet is a 19% line; on the reverse-charge CII base, check it fires none of this batch's rules.
  const ciiLineHits = await hits(cii.replace(ciiLine, byId.get("BR-21").cii));
  for (const id of coreC) assert.ok(!ciiLineHits.has(id), `${id} on the CII line snippet`);
});

test("allowance, charge, period, payee and item pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const batchD = rules.filter((r) => r.file === "en16931-d.json").map((r) => r.id).sort();
  assert.deepEqual(batchD, ["BR-17", "BR-29", "BR-30", "BR-31", "BR-32", "BR-33", "BR-36", "BR-37", "BR-38", "BR-41", "BR-42", "BR-43", "BR-44", "BR-48", "BR-55", "BR-64", "BR-65", "BR-CO-11", "BR-CO-12", "BR-CO-20"]);
  // The UBL base with one document-level allowance or charge on the 19% rate, and its totals redone.
  const totals = (x, t) => x
    .replace('<cbc:TaxAmount currencyID="EUR">48.50</cbc:TaxAmount>', `<cbc:TaxAmount currencyID="EUR">${t.tax}</cbc:TaxAmount>`)
    .replace('<cbc:TaxableAmount currencyID="EUR">200.00</cbc:TaxableAmount>\n      <cbc:TaxAmount currencyID="EUR">38.00</cbc:TaxAmount>', `<cbc:TaxableAmount currencyID="EUR">${t.base19}</cbc:TaxableAmount>\n      <cbc:TaxAmount currencyID="EUR">${t.vat19}</cbc:TaxAmount>`)
    .replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, t.lmt);
  const docAc = (snippet, t) => totals(ubl.replace("<cac:TaxTotal>", `${snippet}\n  <cac:TaxTotal>`), t);
  const A = { tax: "39.00", base19: "150.00", vat19: "28.50", lmt: byId.get("BR-CO-11").ubl };
  const C = { tax: "52.30", base19: "220.00", vat19: "41.80", lmt: byId.get("BR-CO-12").ubl };
  const allow = byId.get("BR-31").ubl;
  const charge = byId.get("BR-36").ubl;
  for (const id of ["BR-32", "BR-33"]) assert.equal(byId.get(id).ubl, allow, `${id} shares the allowance snippet`);
  for (const id of ["BR-37", "BR-38"]) assert.equal(byId.get(id).ubl, charge, `${id} shares the charge snippet`);
  // The allowance and charge snippets, with the BR-CO-11 and BR-CO-12 totals snippets, make a clean invoice.
  await expect(docAc(allow, A), [], "allowance + BR-CO-11 totals snippets");
  await expect(docAc(charge, C), [], "charge + BR-CO-12 totals snippets");
  const noAmount = (s) => s.replace(/\n\s*<cbc:Amount currencyID="EUR">[^<]*<\/cbc:Amount>/, "");
  const noCat = (s) => s.replace(/\n\s*<cac:TaxCategory>[\s\S]*?<\/cac:TaxCategory>/, "");
  const noReason = (s) => s.replace(/\n\s*<cbc:AllowanceChargeReasonCode>[^<]*<\/cbc:AllowanceChargeReasonCode>\n\s*<cbc:AllowanceChargeReason>[^<]*<\/cbc:AllowanceChargeReason>/, "");
  // BR-31/BR-36: a missing amount also breaks the sum and the breakdown of its rate.
  await expect(docAc(noAmount(allow), A), ["BR-31", "BR-CO-11", "BR-S-08"], "BR-31");
  await expect(docAc(noAmount(charge), C), ["BR-36", "BR-CO-12", "BR-S-08"], "BR-36");
  // A percentage and base alone do not satisfy BR-31.
  await expect(docAc(noAmount(allow).replace("</cbc:AllowanceChargeReason>", '</cbc:AllowanceChargeReason>\n  <cbc:MultiplierFactorNumeric>25</cbc:MultiplierFactorNumeric>\n  <cbc:BaseAmount currencyID="EUR">200.00</cbc:BaseAmount>'), A), ["BR-31", "BR-CO-11", "BR-S-08"], "BR-31 with percentage and base");
  // BR-32/BR-37: no category, or a category without the VAT tax scheme.
  await expect(docAc(noCat(allow), A), ["BR-32", "BR-S-08"], "BR-32");
  await expect(docAc(noCat(charge), C), ["BR-37", "BR-S-08"], "BR-37");
  await expect(docAc(charge.replace("\n    <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>", ""), C), ["BR-37"], "BR-37 without the tax scheme");
  // BR-33/BR-38 always come with BR-CO-21/BR-CO-22; an empty reason passes; BR-CO-05/06 never fire.
  await expect(docAc(noReason(allow), A), ["BR-33", "BR-CO-21"], "BR-33");
  await expect(docAc(noReason(charge), C), ["BR-38", "BR-CO-22"], "BR-38");
  await expect(docAc(noReason(allow).replace("</cbc:ChargeIndicator>", "</cbc:ChargeIndicator><cbc:AllowanceChargeReason></cbc:AllowanceChargeReason>"), A), [], "BR-33 passes an empty reason");
  await expect(docAc(allow.replace(">95<", ">104<"), A), [], "BR-CO-05: code 104 with the text Discount passes");
  await expect(docAc(charge.replace(">FC<", ">95<"), C), ["BR-CL-20"], "an allowance code on a charge is BR-CL-20");
  for (const set of SOURCES.en16931.sets) {
    const tests = new Map();
    for (const p of JSON.parse(fs.readFileSync(new URL(`../plain/${set}.json`, import.meta.url), "utf8")).patterns) for (const r of p.rules) for (const c of r.checks) if (/^BR-CO-0[5-8]$/.test(c.id)) tests.set(c.id, c.test);
    assert.deepEqual([...tests.keys()].sort(), ["BR-CO-05", "BR-CO-06", "BR-CO-07", "BR-CO-08"], set);
    for (const [id, t] of tests) assert.equal(t.trim(), "true()", `${id} in ${set} is always true`);
  }
  // BR-CO-11/12: a sum left at zero or out, and a discount entered in the totals only.
  await expect(docAc(allow, { ...A, lmt: A.lmt.replace(">50.00</cbc:AllowanceTotalAmount>", ">0.00</cbc:AllowanceTotalAmount>") }), ["BR-CO-11", "BR-CO-13"], "BR-CO-11 at zero");
  await expect(docAc(allow, { ...A, lmt: A.lmt.replace(/\n\s*<cbc:AllowanceTotalAmount[^>]*>[^<]*<\/cbc:AllowanceTotalAmount>/, "") }), ["BR-CO-11", "BR-CO-13"], "BR-CO-11 left out");
  await expect(totals(ubl, { tax: "48.50", base19: "200.00", vat19: "38.00", lmt: ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0].replace('<cbc:AllowanceTotalAmount currencyID="EUR">0.00', '<cbc:AllowanceTotalAmount currencyID="EUR">50.00') }), ["BR-CO-11", "BR-CO-13"], "BR-CO-11: totals only");
  await expect(docAc(charge, { ...C, lmt: C.lmt.replace(">20.00</cbc:ChargeTotalAmount>", ">0.00</cbc:ChargeTotalAmount>") }), ["BR-CO-12", "BR-CO-13"], "BR-CO-12 at zero");
  // Line allowances and charges (line 1: 2 x 100.00 less or plus 20.00).
  const line1 = /<cac:InvoiceLine>\s*<cbc:ID>1<\/cbc:ID>[\s\S]*?<\/cac:InvoiceLine>/;
  const tail = ubl.match(line1)[0].match(/<cac:Item>[\s\S]*<\/cac:InvoiceLine>/)[0];
  const lineWith = (snippet, lineNet, t) => totals(ubl.replace(line1, snippet.replace(/\n\s*<!--[^>]*-->\n<\/cac:InvoiceLine>/, `\n    ${tail}`)), t)
    .replace('<cbc:LineExtensionAmount currencyID="EUR">350.00</cbc:LineExtensionAmount>', `<cbc:LineExtensionAmount currencyID="EUR">${lineNet}</cbc:LineExtensionAmount>`);
  const lmtFor = (net, vat) => ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0]
    .replace('<cbc:TaxExclusiveAmount currencyID="EUR">350.00', `<cbc:TaxExclusiveAmount currencyID="EUR">${net}`)
    .replace('<cbc:TaxInclusiveAmount currencyID="EUR">398.50', `<cbc:TaxInclusiveAmount currencyID="EUR">${(Number(net) + Number(vat)).toFixed(2)}`)
    .replace('<cbc:PayableAmount currencyID="EUR">300.00', `<cbc:PayableAmount currencyID="EUR">${(Number(net) + Number(vat) - 98.5).toFixed(2)}`);
  const LA = { tax: "44.70", base19: "180.00", vat19: "34.20", lmt: lmtFor("330.00", "44.70") };
  const LC = { tax: "52.30", base19: "220.00", vat19: "41.80", lmt: lmtFor("370.00", "52.30") };
  const la = byId.get("BR-41").ubl;
  const lc = byId.get("BR-43").ubl;
  assert.equal(byId.get("BR-42").ubl, la);
  assert.equal(byId.get("BR-44").ubl, lc);
  await expect(lineWith(la, "330.00", LA), [], "line allowance snippet");
  await expect(lineWith(lc, "370.00", LC), [], "line charge snippet");
  await expect(lineWith(noAmount(la), "330.00", LA), ["BR-41"], "BR-41");
  await expect(lineWith(noReason(la), "330.00", LA), ["BR-42", "BR-CO-23"], "BR-42");
  await expect(lineWith(noAmount(lc), "370.00", LC), ["BR-43"], "BR-43");
  await expect(lineWith(noReason(lc), "370.00", LC), ["BR-44", "BR-CO-24"], "BR-44");
  // Plain EN 16931 does not check that the line net amount was reduced (Peppol R120 does).
  const notReduced = lineWith(la, "350.00", { tax: "48.50", base19: "200.00", vat19: "38.00", lmt: ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0] }).replace('<cbc:LineExtensionAmount currencyID="EUR">180.00</cbc:LineExtensionAmount>', '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>');
  await expect(notReduced, [], "line allowance not subtracted: no EN 16931 rule fires");
  await expect(lineWith(la.replace("</cbc:Amount>", '</cbc:Amount>\n    <cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>'), "330.00", LA), ["UBL-CR-558"], "a VAT category on a line allowance is UBL-CR-558");
  // Periods.
  const ip = (s, e) => ubl.replace("<cac:AccountingSupplierParty>", `<cac:InvoicePeriod><cbc:StartDate>${s}</cbc:StartDate><cbc:EndDate>${e}</cbc:EndDate></cac:InvoicePeriod>\n  <cac:AccountingSupplierParty>`);
  await expect(ubl.replace("<cac:AccountingSupplierParty>", `${byId.get("BR-29").ubl}\n  <cac:AccountingSupplierParty>`), [], "BR-29 snippet");
  await expect(ip("2026-08-31", "2026-08-01"), ["BR-29"], "BR-29");
  await expect(ip("2026-08-01", "2026-08-01"), [], "BR-29: one day passes");
  await expect(ip("01.08.2026", "31.08.2026"), ["XML-VALUE-01"], "BR-29: a German date is a value error");
  await expect(ip("2026-08-01T00:00:00", "2026-08-31"), ["XML-VALUE-01"], "BR-29: a date with a time is a value error");
  const ciiPeriod = (s, e) => cii.replace("<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", `<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>${byId.get("BR-29").cii.replace(/20260801(.*)20260831/s, `${s}$1${e}`)}`);
  await expect(ciiPeriod("20260801", "20260831"), [], "BR-29 CII snippet");
  await expect(ciiPeriod("20260831", "20260801"), ["BR-29"], "BR-29 CII");
  const linePeriod = (p) => ubl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    ${p}\n    <cac:Item>`);
  await expect(linePeriod("<cac:InvoicePeriod><cbc:StartDate>2026-08-01</cbc:StartDate><cbc:EndDate>2026-08-31</cbc:EndDate></cac:InvoicePeriod>"), [], "BR-30 period ok");
  await expect(linePeriod("<cac:InvoicePeriod><cbc:StartDate>2026-08-31</cbc:StartDate><cbc:EndDate>2026-08-01</cbc:EndDate></cac:InvoicePeriod>"), ["BR-30"], "BR-30");
  await expect(linePeriod("<cac:InvoicePeriod></cac:InvoicePeriod>"), ["BR-CO-20"], "an empty line period is BR-CO-20");
  // BR-17: the payee needs a PartyName/Name that is not the seller's; UBL adds UBL-SR-19 to -21.
  const payee = (p) => ubl.replace("<cac:PaymentMeans>", `${p}\n  <cac:PaymentMeans>`);
  const SR = ["UBL-SR-19", "UBL-SR-20", "UBL-SR-21"];
  await expect(payee(byId.get("BR-17").ubl), [], "BR-17 snippet");
  await expect(payee("<cac:PayeeParty><cac:PartyIdentification><cbc:ID>12345</cbc:ID></cac:PartyIdentification></cac:PayeeParty>"), ["BR-17", ...SR], "BR-17 identifier only");
  await expect(payee("<cac:PayeeParty><cac:PartyName><cbc:Name>Supplier GmbH</cbc:Name></cac:PartyName></cac:PayeeParty>"), ["BR-17", ...SR], "BR-17 payee is the seller");
  await expect(payee("<cac:PayeeParty><cac:PartyLegalEntity><cbc:RegistrationName>Factor Bank AG</cbc:RegistrationName></cac:PartyLegalEntity></cac:PayeeParty>"), ["BR-17", "UBL-CR-275", ...SR], "BR-17 name in PartyLegalEntity");
  const ciiPayee = (n) => cii.replace("<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", `<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:PayeeTradeParty>${n}</ram:PayeeTradeParty>`);
  await expect(ciiPayee("<ram:Name>Factor Bank AG</ram:Name>"), [], "BR-17 CII");
  await expect(ciiPayee("<ram:Name>Supplier GmbH</ram:Name>"), ["BR-17"], "BR-17 CII payee is the seller");
  await expect(ciiPayee("<ram:ID>12345</ram:ID>"), ["BR-17"], "BR-17 CII identifier only");
  // BR-48: UBL adds BR-CO-17 and BR-S-09; CII alone; the CII snippet is the base's breakdown.
  await expect(ubl.replace("<cbc:ID>S</cbc:ID>\n        <cbc:Percent>7</cbc:Percent>\n        <cac:TaxScheme>", "<cbc:ID>S</cbc:ID>\n        <cac:TaxScheme>"), ["BR-48", "BR-CO-17", "BR-S-09"], "BR-48 UBL");
  await expect(ubl.replace("<cbc:Percent>7</cbc:Percent>\n        <cac:TaxScheme>", "<cbc:Percent></cbc:Percent>\n        <cac:TaxScheme>"), ["XML-VALUE-01"], "BR-48: an empty rate is a value error");
  const ciiTax = /<ram:ApplicableTradeTax>\s*<ram:CalculatedAmount>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  await expect(cii.replace(ciiTax, byId.get("BR-48").cii), [], "BR-48 CII snippet");
  await expect(cii.replace(ciiTax, byId.get("BR-48").cii.replace(/\n\s*<ram:RateApplicablePercent>0<\/ram:RateApplicablePercent>/, "")), ["BR-48"], "BR-48 CII");
  await expect(ubl.replace(/<cac:TaxSubtotal>\s*<cbc:TaxableAmount currencyID="EUR">150.00[\s\S]*?<\/cac:TaxSubtotal>/, byId.get("BR-48").ubl), [], "BR-48 UBL snippet");
  // BR-55: a date alone fails (with UBL-SR-07); an empty number passes in UBL, fails in CII.
  const billing = (r) => ubl.replace("<cac:AccountingSupplierParty>", `${r}\n  <cac:AccountingSupplierParty>`);
  await expect(billing(byId.get("BR-55").ubl), [], "BR-55 snippet");
  await expect(billing("<cac:BillingReference><cac:InvoiceDocumentReference><cbc:IssueDate>2026-08-01</cbc:IssueDate></cac:InvoiceDocumentReference></cac:BillingReference>"), ["BR-55", "UBL-SR-07"], "BR-55 date only");
  await expect(billing("<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID></cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>"), [], "BR-55: an empty number passes in UBL");
  const ciiRef = (r) => cii.replace("<ram:SpecifiedTradePaymentTerms>", `${r}\n      <ram:SpecifiedTradePaymentTerms>`);
  await expect(ciiRef("<ram:InvoiceReferencedDocument><ram:IssuerAssignedID></ram:IssuerAssignedID></ram:InvoiceReferencedDocument>"), ["BR-55"], "BR-55: an empty number fails in CII");
  await expect(ciiRef(byId.get("BR-55").cii.replace(/qdt:/g, "udt:")), [], "BR-55 CII snippet");
  // BR-64/BR-65 and the code-list rules a written-out name fails instead.
  const item = (x) => ubl.replace("<cbc:Name>Consulting</cbc:Name>", `<cbc:Name>Consulting</cbc:Name>${x}`);
  await expect(item('<cac:StandardItemIdentification><cbc:ID schemeID="0160">4012345000016</cbc:ID></cac:StandardItemIdentification>'), [], "BR-64 ok");
  await expect(item("<cac:StandardItemIdentification><cbc:ID>4012345000016</cbc:ID></cac:StandardItemIdentification>"), ["BR-64"], "BR-64");
  await expect(item('<cac:StandardItemIdentification><cbc:ID schemeID="GTIN">4012345000016</cbc:ID></cac:StandardItemIdentification>'), ["BR-CL-21"], "GTIN as a word is BR-CL-21");
  await expect(cii.replace("<ram:SpecifiedTradeProduct><ram:Name>", "<ram:SpecifiedTradeProduct><ram:GlobalID>4012345000016</ram:GlobalID><ram:Name>"), ["BR-64", "CII-SR-046"], "BR-64 CII");
  await expect(item('<cac:CommodityClassification><cbc:ItemClassificationCode listID="STI">72224000</cbc:ItemClassificationCode></cac:CommodityClassification>'), [], "BR-65 ok");
  await expect(item("<cac:CommodityClassification><cbc:ItemClassificationCode>72224000</cbc:ItemClassificationCode></cac:CommodityClassification>"), ["BR-65"], "BR-65");
  await expect(item('<cac:CommodityClassification><cbc:ItemClassificationCode listID="CPV">72224000</cbc:ItemClassificationCode></cac:CommodityClassification>'), ["BR-CL-13"], "CPV as a word is BR-CL-13");
});

test("VAT category pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl0 = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii0 = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const batchE = rules.filter((r) => r.file === "en16931-e.json").map((r) => r.id).sort();
  assert.equal(batchE.length, 32);
  // UBL: line 1 only (200.00), one breakdown entry, nothing prepaid; category, rates and reason as given.
  const REASON = { E: "Kleinunternehmer gemäß § 19 UStG", AE: "Reverse charge", K: "Intra-community supply", G: "Export outside the EU", O: "Not subject to VAT", Z: null, S: null };
  const ubl = (c, o = {}) => {
    const { pct = c === "O" ? null : c === "S" ? "19" : "0", reason = REASON[c], buyerVat = { AE: "DE123456789", K: "FR40303265045" }[c], sellerTax = c === "O" ? "none" : "vat", lineCat = c, linePct = pct, bdCat = c, extraBd = "", tax = c === "S" ? "38.00" : "0.00" } = o;
    const p = (v) => (v === null ? "" : `\n        <cbc:Percent>${v}</cbc:Percent>`);
    const r = reason === null ? "" : `\n        <cbc:TaxExemptionReason>${reason}</cbc:TaxExemptionReason>`;
    const gross = (200 + Number(tax)).toFixed(2);
    let x = ubl0.replace(/<cac:InvoiceLine>\s*<cbc:ID>2<\/cbc:ID>[\s\S]*?<\/cac:InvoiceLine>\s*/, "")
      .replace(/<cac:TaxTotal>[\s\S]*?<\/cac:TaxTotal>/, `<cac:TaxTotal>\n    <cbc:TaxAmount currencyID="EUR">${tax}</cbc:TaxAmount>\n    <cac:TaxSubtotal>\n      <cbc:TaxableAmount currencyID="EUR">200.00</cbc:TaxableAmount>\n      <cbc:TaxAmount currencyID="EUR">${tax}</cbc:TaxAmount>\n      <cac:TaxCategory>\n        <cbc:ID>${bdCat}</cbc:ID>${p(pct)}${r}\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n      </cac:TaxCategory>\n    </cac:TaxSubtotal>${extraBd}\n  </cac:TaxTotal>`)
      .replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, `<cac:LegalMonetaryTotal>\n    <cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cbc:TaxExclusiveAmount currencyID="EUR">200.00</cbc:TaxExclusiveAmount>\n    <cbc:TaxInclusiveAmount currencyID="EUR">${gross}</cbc:TaxInclusiveAmount>\n    <cbc:PayableAmount currencyID="EUR">${gross}</cbc:PayableAmount>\n  </cac:LegalMonetaryTotal>`)
      .replace(/<cac:ClassifiedTaxCategory>[\s\S]*?<\/cac:ClassifiedTaxCategory>/, `<cac:ClassifiedTaxCategory>\n        <cbc:ID>${lineCat}</cbc:ID>${p(linePct)}\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n      </cac:ClassifiedTaxCategory>`);
    if (buyerVat) x = x.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Customer AG", `<cac:PartyTaxScheme><cbc:CompanyID>${buyerVat}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>\n      <cac:PartyLegalEntity><cbc:RegistrationName>Customer AG`);
    if (sellerTax !== "vat") x = x.replace(/<cac:PartyTaxScheme>\s*<cbc:CompanyID>DE136695976[\s\S]*?<\/cac:PartyTaxScheme>/, sellerTax === "fc" ? "<cac:PartyTaxScheme><cbc:CompanyID>201/123/45678</cbc:CompanyID><cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>" : "");
    if (c === "O" || o.legalId) x = x.replace("<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName>", "<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName><cbc:CompanyID>HRB 12345</cbc:CompanyID>");
    if (c === "K") x = x.replace("<cac:PaymentMeans>", "<cac:Delivery><cbc:ActualDeliveryDate>2026-08-20</cbc:ActualDeliveryDate><cac:DeliveryLocation><cac:Address><cac:Country><cbc:IdentificationCode>FR</cbc:IdentificationCode></cac:Country></cac:Address></cac:DeliveryLocation></cac:Delivery>\n  <cac:PaymentMeans>");
    return x;
  };
  // CII: the reverse-charge base (one 250.00 line) switched to another category.
  const cii = (c) => {
    let x = cii0.replaceAll("<ram:CategoryCode>AE</ram:CategoryCode>", `<ram:CategoryCode>${c}</ram:CategoryCode>`);
    x = REASON[c] === null ? x.replace("<ram:ExemptionReason>Reverse charge</ram:ExemptionReason>\n", "") : x.replace(">Reverse charge</ram:ExemptionReason>", `>${REASON[c]}</ram:ExemptionReason>`);
    if (c === "O") x = x.replace(/<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">[^<]*<\/ram:ID><\/ram:SpecifiedTaxRegistration>/g, "").replaceAll("<ram:RateApplicablePercent>0</ram:RateApplicablePercent>", "").replace("<ram:Name>Supplier GmbH</ram:Name>", "<ram:Name>Supplier GmbH</ram:Name><ram:SpecifiedLegalOrganization><ram:ID>HRB 12345</ram:ID></ram:SpecifiedLegalOrganization>");
    if (c === "K") x = x.replace("<ram:ApplicableHeaderTradeDelivery/>", '<ram:ApplicableHeaderTradeDelivery><ram:ShipToTradeParty><ram:PostalTradeAddress><ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty><ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">20260820</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent></ram:ApplicableHeaderTradeDelivery>');
    return x;
  };
  const P = { E: "BR-E", AE: "BR-AE", K: "BR-IC", G: "BR-G", O: "BR-O", Z: "BR-Z" };
  const CATS = Object.keys(P);
  const ublBd = /<cac:TaxSubtotal>[\s\S]*?<\/cac:TaxSubtotal>/;
  const ciiBd = /<ram:ApplicableTradeTax>\s*<ram:CalculatedAmount>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  const ciiLine = /<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  const ublBase = (x, v) => x.replace('<cbc:TaxableAmount currencyID="EUR">200.00', `<cbc:TaxableAmount currencyID="EUR">${v}`);
  const ciiBase = (x, v) => x.replace("<ram:BasisAmount>250.00", `<ram:BasisAmount>${v}`);
  const sub = (c) => `\n    <cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">0.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">0.00</cbc:TaxAmount><cac:TaxCategory><cbc:ID>${c}</cbc:ID><cbc:Percent>${c === "S" ? 19 : 0}</cbc:Percent>${REASON[c] ? "<cbc:TaxExemptionReason>x</cbc:TaxExemptionReason>" : ""}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>`;
  for (const c of CATS) {
    await expect(ubl(c), [], `${c}: UBL base is clean`);
    await expect(cii(c), [], `${c}: CII base is clean`);
    // Breakdown snippets (01, 08, 09, 10) and line snippets (05) put back make the file clean.
    for (const n of ["01", "08", "09", "10"]) {
      const r = byId.get(`${P[c]}-${n}`);
      if (!r || r.file !== "en16931-e.json") continue;
      await expect(ubl(c).replace(ublBd, r.ubl.replace("<cac:TaxTotal>", "").replace(/<\/cac:TaxTotal>|<cbc:TaxAmount currencyID="EUR">0.00<\/cbc:TaxAmount>\s*(?=<cac:TaxSubtotal>)/g, "")), [], `${r.id} UBL snippet`);
      await expect(cii(c).replace(ciiBd, r.cii), [], `${r.id} CII snippet`);
    }
    const r05 = byId.get(`${P[c]}-05`);
    if (r05 && r05.file === "en16931-e.json") {
      await expect(ubl(c).replace(/<cac:ClassifiedTaxCategory>[\s\S]*?<\/cac:ClassifiedTaxCategory>/, r05.ubl), [], `${r05.id} UBL snippet`);
      await expect(cii(c).replace(ciiLine, `<ram:SpecifiedLineTradeSettlement>${r05.cii}`), [], `${r05.id} CII snippet`);
    }
    // 08: UBL exact; CII under 1.00 passes except for O, which is exact.
    await expect(ublBase(ubl(c), "199.99"), [`${P[c]}-08`], `${c}-08 UBL 0.01 off`);
    await expect(ciiBase(cii(c), "249.50"), c === "O" ? ["BR-O-08"] : [], `${c}-08 CII 0.50 off`);
    await expect(ciiBase(cii(c), "249.01"), c === "O" ? ["BR-O-08"] : [], `${c}-08 CII 0.99 off`);
    await expect(ciiBase(cii(c), "249.00"), [`${P[c]}-08`], `${c}-08 CII 1.00 off`);
    // 09: a tax amount brings BR-CO-17 and BR-CO-15 (totals raised too) or BR-CO-14 (breakdown only).
    await expect(ubl(c).replace(/<cbc:TaxAmount currencyID="EUR">0.00<\/cbc:TaxAmount>/g, '<cbc:TaxAmount currencyID="EUR">38.00</cbc:TaxAmount>'), [`${P[c]}-09`, "BR-CO-15", "BR-CO-17"], `${c}-09 UBL, both amounts`);
    await expect(ubl(c).replace(/(<cac:TaxSubtotal>[\s\S]*?)<cbc:TaxAmount currencyID="EUR">0.00/, '$1<cbc:TaxAmount currencyID="EUR">38.00'), [`${P[c]}-09`, "BR-CO-14", "BR-CO-17"], `${c}-09 UBL, breakdown only`);
    // A wrong category in the breakdown: the category's own -01 (BR-E-01 already has a page); a reason left on S is BR-S-10.
    await expect(ubl(c, { bdCat: "S", reason: null, pct: "0", linePct: c === "O" ? null : "0" }), [`${P[c]}-01`, "BR-S-01", "BR-S-08"], `${c}-01 UBL no entry`);
    if (c !== "O" && c !== "Z") await expect(ubl(c, { bdCat: "S" }), [`${P[c]}-01`, "BR-S-01", "BR-S-08", "BR-S-10"], `${c}-01 UBL, S entry keeps the reason`);
    if (c !== "O") {
      // Two entries of the category fail -01 and -08; an entry with no line of the category: UBL -08, CII -01 and -08.
      await expect(ubl(c, { extraBd: sub(c) }), [`${P[c]}-01`, `${P[c]}-08`], `${c}-01 two entries`);
      await expect(ubl(c, { lineCat: "S", linePct: "19" }), [`${P[c]}-08`, "BR-S-01"], `${c} entry without a line, UBL`);
      await expect(cii(c).replace(new RegExp(`(<ram:SpecifiedLineTradeSettlement>\\s*<ram:ApplicableTradeTax>\\s*<ram:TypeCode>VAT</ram:TypeCode>\\s*)<ram:CategoryCode>${c}</ram:CategoryCode>`), "$1<ram:CategoryCode>S</ram:CategoryCode>"), [`${P[c]}-01`, `${P[c]}-08`, "BR-S-01", "BR-S-05"], `${c} entry without a line, CII`);
      // 05: rate 19 or no rate on the line; the same rate in the breakdown adds BR-CO-17.
      await expect(ubl(c, { linePct: "19" }), [`${P[c]}-05`], `${c}-05 rate 19`);
      await expect(ubl(c, { linePct: null }), [`${P[c]}-05`], `${c}-05 no rate`);
      await expect(ubl(c, { pct: "19" }), [`${P[c]}-05`, "BR-CO-17"], `${c}-05 rate 19 on line and breakdown`);
      await expect(cii(c).replace(/(<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>[\s\S]*?)<ram:RateApplicablePercent>0<\/ram:RateApplicablePercent>/, "$1"), [`${P[c]}-05`], `${c}-05 CII no rate`);
    }
    // 10 (and E-10, AE-10): a code alone passes, an empty element passes, none fails.
    if (c !== "Z") {
      await expect(ubl(c, { reason: null }), [`${P[c]}-10`], `${c}-10 no reason`);
      await expect(ubl(c, { reason: "" }), [], `${c}-10 empty reason passes`);
      await expect(cii(c).replace(/<ram:ExemptionReason>[^<]*<\/ram:ExemptionReason>/, "<ram:ExemptionReason></ram:ExemptionReason>"), [], `${c}-10 CII empty reason passes`);
    }
  }
  // 02: a tax number (FC) satisfies E-02 and Z-02 but then BR-CO-26 wants BT-29/BT-30; G-02 and IC-02 want the VAT number.
  for (const c of ["E", "Z", "G", "K", "AE"]) await expect(ubl(c, { sellerTax: "none" }), [{ AE: "BR-AE-02", K: "BR-IC-02" }[c] ?? `${P[c]}-02`, "BR-CO-26"], `${c}: no seller tax id`);
  await expect(ubl("E", { sellerTax: "fc" }), ["BR-CO-26"], "E-02: FC passes, BR-CO-26 remains");
  await expect(ubl("E", { sellerTax: "fc", legalId: true }), [], "E-02: FC + legal id is clean");
  await expect(ubl("G", { sellerTax: "fc", legalId: true }), ["BR-G-02"], "G-02: FC alone fails");
  const sellerTaxUbl = /<cac:PartyTaxScheme>\s*<cbc:CompanyID>DE136695976[\s\S]*?<\/cac:PartyLegalEntity>/;
  for (const id of ["BR-E-02", "BR-Z-02"]) await expect(ubl(id === "BR-E-02" ? "E" : "Z").replace(sellerTaxUbl, byId.get(id).ubl), [], `${id} UBL snippet`);
  await expect(ubl("G").replace(/<cac:PartyTaxScheme>\s*<cbc:CompanyID>DE136695976[\s\S]*?<\/cac:PartyTaxScheme>/, byId.get("BR-G-02").ubl), [], "BR-G-02 UBL snippet");
  const sellerCii = /<ram:PostalTradeAddress><ram:CountryID>DE<\/ram:CountryID><\/ram:PostalTradeAddress>\s*<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">DE136695976<\/ram:ID><\/ram:SpecifiedTaxRegistration>/;
  for (const [id, c] of [["BR-E-02", "E"], ["BR-Z-02", "Z"], ["BR-G-02", "G"]]) {
    const s = byId.get(id).cii;
    await expect(cii(c).replace(sellerCii, id === "BR-G-02" ? `<ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>${s}` : s), [], `${id} CII snippet`);
  }
  await expect(cii("G").replace(sellerCii, byId.get("BR-E-02").cii), ["BR-G-02"], "G-02 CII: FC fails");
  // O-02: any of the seller's or the buyer's VAT number fails; the snippet's seller party is clean.
  await expect(ubl("O", { sellerTax: "vat" }), ["BR-O-02"], "O-02 seller VAT");
  await expect(ubl("O", { buyerVat: "DE123456789" }), ["BR-O-02"], "O-02 buyer VAT");
  const addr = ubl("O").match(/<cac:PostalAddress>\s*<cbc:StreetName>[\s\S]*?<\/cac:PostalAddress>/)[0];
  await expect(ubl("O").replace(/<cac:AccountingSupplierParty>[\s\S]*?<\/cac:AccountingSupplierParty>/, byId.get("BR-O-02").ubl.replace("<!-- no cac:PartyTaxScheme with the VAT scheme -->", addr)), [], "BR-O-02 UBL snippet");
  await expect(cii("O").replace(/<ram:SellerTradeParty>[\s\S]*?<\/ram:SellerTradeParty>/, byId.get("BR-O-02").cii), [], "BR-O-02 CII snippet");
  // O-05: a rate of 0 fails.
  await expect(ubl("O", { linePct: "0" }), ["BR-O-05"], "O-05 rate 0");
  await expect(ubl("O", { linePct: "0", pct: "0" }), ["BR-O-05"], "O-05 rate 0 on line and breakdown");
  // O-11/O-12: an S entry beside O; an S line under an O breakdown (UBL with O-08, CII with O-01 and O-11).
  await expect(ubl("O", { extraBd: sub("S") }), ["BR-O-11", "BR-S-01", "BR-S-08"], "O-11 UBL");
  await expect(ubl("O", { lineCat: "S", linePct: "19" }), ["BR-O-08", "BR-O-12", "BR-S-01", "BR-S-02"], "O-12 UBL");
  await expect(cii("O").replace(/(<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>\s*<ram:TypeCode>VAT<\/ram:TypeCode>\s*)<ram:CategoryCode>O<\/ram:CategoryCode>/, "$1<ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>19</ram:RateApplicablePercent>"), ["BR-O-01", "BR-O-08", "BR-O-11", "BR-O-12", "BR-S-01", "BR-S-02"], "O-11 + O-12 CII");
  await expect(ubl("O").replace(/<cac:TaxTotal>[\s\S]*?<\/cac:TaxTotal>/, byId.get("BR-O-11").ubl), [], "BR-O-11 UBL snippet");
  await expect(ubl("O").replace(/<cac:ClassifiedTaxCategory>[\s\S]*?<\/cac:ClassifiedTaxCategory>/, byId.get("BR-O-12").ubl), [], "BR-O-12 UBL snippet");
  // S-10: a text, a code or an empty element on an S entry fails; the snippet is clean.
  await expect(ubl("S"), [], "S base is clean");
  await expect(ubl("S", { reason: "USt 19 %" }), ["BR-S-10"], "S-10 text");
  await expect(ubl("S", { reason: "" }), ["BR-S-10"], "S-10 empty element");
  await expect(ubl("S", { reason: "x" }).replace(/<cbc:TaxExemptionReason>x<\/cbc:TaxExemptionReason>/, "<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode>"), ["BR-S-10"], "S-10 code");
  await expect(ubl("S", { reason: "x" }).replace(ublBd, byId.get("BR-S-10").ubl), [], "BR-S-10 snippet");
});

// The code-list pages (rules/data/en16931-cl.json): each claim about what fails and what passes.
test("code-list pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => [...new Set((await runPlain(xml)).findings.map((f) => f.rule))].sort();
  const expect = async (xml, ids, label) => assert.deepEqual(await hits(xml), [...ids].sort(), label);
  assert.deepEqual(rules.filter((r) => r.file === "en16931-cl.json").map((r) => r.id).sort(), ["BR-CL-03", "BR-CL-04", "BR-CL-05", "BR-CL-06", "BR-CL-07", "BR-CL-08", "BR-CL-10", "BR-CL-11", "BR-CL-13", "BR-CL-15", "BR-CL-16", "BR-CL-17", "BR-CL-18", "BR-CL-19", "BR-CL-20", "BR-CL-21", "BR-CL-22", "BR-CL-24", "BR-CL-25", "BR-CL-26"]);
  const top = (x) => ubl.replace("<cac:AccountingSupplierParty>", `${x}\n  <cac:AccountingSupplierParty>`);
  const after = (anchor) => (x) => ubl.replace(anchor, `${anchor}${x}`);
  const buyer = after('<cbc:EndpointID schemeID="0088">4098765000003</cbc:EndpointID>');
  const seller = after('<cbc:EndpointID schemeID="0088">4012345000009</cbc:EndpointID>');
  const buyerReg = after("<cbc:RegistrationName>Customer AG</cbc:RegistrationName>");
  const cur = (c) => ubl.replace(">EUR</cbc:DocumentCurrencyCode>", `>${c}</cbc:DocumentCurrencyCode>`);
  // BR-CL-03/04/05: lower case, a word and a withdrawn code fail; an empty currencyID fails.
  for (const c of ["eur", "Euro", "DEM"]) await expect(cur(c), ["BR-CL-04", "BR-CO-15"], `BR-CL-04 ${c}`);
  await expect(cii.replace(">EUR</ram:InvoiceCurrencyCode>", ">eur</ram:InvoiceCurrencyCode>"), ["BR-CL-04"], "BR-CL-04 CII");
  for (const c of ["€", ""]) await expect(ubl.replace('<cbc:TaxAmount currencyID="EUR">38.00', `<cbc:TaxAmount currencyID="${c}">38.00`), ["BR-CL-03"], `BR-CL-03 "${c}"`);
  await expect(after("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>")("<cbc:TaxCurrencyCode>Euro</cbc:TaxCurrencyCode>"), ["BR-53", "BR-CL-05"], "BR-CL-05 with BR-53 (the second VAT total)");
  // BR-CL-06: UBL takes 35, not CII's 29 or a date; CII refuses UBL's 35.
  const period = (c) => top(`<cac:InvoicePeriod><cbc:DescriptionCode>${c}</cbc:DescriptionCode></cac:InvoicePeriod>`);
  await expect(period("35"), [], "BR-CL-06 35 in UBL");
  for (const c of ["29", "2026-08-24"]) await expect(period(c), ["BR-CL-06"], `BR-CL-06 ${c} in UBL`);
  await expect(cii.replace("<ram:CategoryCode>AE</ram:CategoryCode>", "<ram:CategoryCode>AE</ram:CategoryCode><ram:DueDateTypeCode>35</ram:DueDateTypeCode>"), ["BR-CL-06", "CII-DT-058"], "BR-CL-06 35 in CII");
  // BR-CL-10: a word, an EAS-only code and SEPA on the buyer fail; SEPA on the seller, no scheme, and 0088 pass.
  const pid = (s, v = "4098765000003") => `<cac:PartyIdentification><cbc:ID${s === null ? "" : ` schemeID="${s}"`}>${v}</cbc:ID></cac:PartyIdentification>`;
  for (const s of ["9930", "GLN", "SEPA"]) await expect(buyer(pid(s)), ["BR-CL-10"], `BR-CL-10 ${s} on the buyer`);
  await expect(seller(pid("SEPA", "DE98ZZZ09999999999")), [], "BR-CL-10 SEPA on the seller");
  await expect(buyer(pid(null)), [], "BR-CL-10 no scheme");
  await expect(buyer(byId.get("BR-CL-10").ubl), [], "BR-CL-10 snippet");
  // BR-CL-11: HRB and a VAT-number EAS code fail; no scheme and the snippet's 0002 pass.
  for (const s of ["HRB", "9957"]) await expect(buyerReg(`<cbc:CompanyID schemeID="${s}">12345</cbc:CompanyID>`), ["BR-CL-11"], `BR-CL-11 ${s}`);
  await expect(buyerReg("<cbc:CompanyID>HRB 12345</cbc:CompanyID>"), [], "BR-CL-11 no scheme");
  await expect(ubl.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Customer AG</cbc:RegistrationName></cac:PartyLegalEntity>", byId.get("BR-CL-11").ubl), [], "BR-CL-11 snippet");
  // BR-CL-16: a leading zero and a word fail; the name attribute carries the words.
  for (const c of ["058", "SEPA"]) await expect(ubl.replace("<cbc:PaymentMeansCode>58<", `<cbc:PaymentMeansCode>${c}<`), ["BR-CL-16"], `BR-CL-16 ${c}`);
  await expect(cii.replace("<ram:TypeCode>58</ram:TypeCode>", "<ram:TypeCode>SEPA</ram:TypeCode>"), ["BR-CL-16"], "BR-CL-16 CII");
  await expect(ubl.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>/, byId.get("BR-CL-16").ubl), [], "BR-CL-16 snippet");
  // BR-CL-17/18: AA (a UNCL 5305 code EN 16931 leaves out) and lower case fail.
  for (const c of ["AA", "s"]) await expect(ubl.replace("<cbc:ID>S</cbc:ID>\n        <cbc:Percent>7</cbc:Percent>", `<cbc:ID>${c}</cbc:ID>\n        <cbc:Percent>7</cbc:Percent>`), ["BR-CL-17"], `BR-CL-17 ${c}`);
  const line = ubl.match(/<cac:ClassifiedTaxCategory>\s*<cbc:ID>S<\/cbc:ID>/)[0];
  await expect(ubl.replace(line, line.replace(">S<", ">AA<")), ["BR-CL-18", "BR-S-08"], "BR-CL-18 AA (the S breakdown then lacks that line: BR-S-08)");
  // BR-CL-22: case is ignored; a shortened code fails (BR-S-10 fires for any reason on an S entry).
  const reason = (c) => ubl.replace("<cbc:Percent>7</cbc:Percent>\n        <cac:TaxScheme>", `<cbc:Percent>7</cbc:Percent><cbc:TaxExemptionReasonCode>${c}</cbc:TaxExemptionReasonCode>\n        <cac:TaxScheme>`);
  await expect(reason("vatex-eu-ae"), ["BR-S-10"], "BR-CL-22 ignores case");
  await expect(reason("AE"), ["BR-CL-22", "BR-S-10"], "BR-CL-22 AE");
  // BR-CL-24: letter for letter; the snippet's image/jpeg passes.
  const att = (m) => top(`<cac:AdditionalDocumentReference><cbc:ID>TS-1</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="${m}" filename="a">JVBERi0=</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>`);
  for (const m of ["image/jpg", "application/PDF"]) await expect(att(m), ["BR-CL-24"], `BR-CL-24 ${m}`);
  await expect(top(byId.get("BR-CL-24").ubl), [], "BR-CL-24 snippet");
  // BR-CL-25: EM and 0204 pass; em and DE:VAT fail.
  const ep = (s, v) => ubl.replace('schemeID="0088">4098765000003', `schemeID="${s}">${v}`);
  await expect(ep("EM", "ap@example.com"), [], "BR-CL-25 EM");
  await expect(ep("0204", "04011000-12345-34"), [], "BR-CL-25 0204");
  for (const [s, v] of [["em", "ap@example.com"], ["DE:VAT", "DE123456789"]]) await expect(ep(s, v), ["BR-CL-25"], `BR-CL-25 ${s}`);
  // Part 2 (2026-12-05, br-cl-pages-part-2): BR-CL-07, -08, -13, -15, -19, -20, -21, -26.
  const item = (x) => ubl.replace("<cbc:Name>Consulting</cbc:Name>", `<cbc:Name>Consulting</cbc:Name>${x}`);
  const ciiProduct = (x) => cii.replace("<ram:Name>Software integration hours</ram:Name>", `<ram:Name>Software integration hours</ram:Name>${x}`);
  // BR-CL-07: AEP and ZZZ pass, PO, CPV and lower case fail, no scheme passes; CII the same.
  const obj = (s) => top(`<cac:AdditionalDocumentReference><cbc:ID${s === null ? "" : ` schemeID="${s}"`}>PRJ-2026-17</cbc:ID><cbc:DocumentTypeCode>130</cbc:DocumentTypeCode></cac:AdditionalDocumentReference>`);
  for (const s of ["AEP", "AWV", "ZZZ", null]) await expect(obj(s), [], `BR-CL-07 ${s}`);
  for (const s of ["PO", "CPV", "aep"]) await expect(obj(s), ["BR-CL-07"], `BR-CL-07 ${s}`);
  await expect(top(byId.get("BR-CL-07").ubl), [], "BR-CL-07 snippet");
  const ciiRef = (x) => cii.replace("</ram:BuyerTradeParty>", `</ram:BuyerTradeParty>${x}`);
  await expect(ciiRef(byId.get("BR-CL-07").cii), [], "BR-CL-07 CII snippet");
  await expect(ciiRef(byId.get("BR-CL-07").cii.replace(">AEP<", ">PO<")), ["BR-CL-07"], "BR-CL-07 CII PO");
  // BR-CL-08: UBL reads the first two # anywhere in the note, and only three characters between them.
  const note = (x) => ubl.replace("<cbc:DocumentCurrencyCode>", `<cbc:Note>${x}</cbc:Note>\n  <cbc:DocumentCurrencyCode>`);
  for (const x of ["#AAI#Delivery to gate 3.", "#REG#Text", "#AAIX#Text", "No subject"]) await expect(note(x), [], `BR-CL-08 ${x}`);
  for (const x of ["#XYZ#Text", "#aai#Text", "Batch #A1B# delivered"]) await expect(note(x), ["BR-CL-08"], `BR-CL-08 ${x}`);
  const ciiNote = (x) => cii.replace("</ram:IssueDateTime>", `</ram:IssueDateTime>${x}`);
  await expect(ciiNote(byId.get("BR-CL-08").cii), [], "BR-CL-08 CII snippet");
  for (const c of ["XYZ", "aai"]) await expect(ciiNote(byId.get("BR-CL-08").cii.replace(">AAI<", `>${c}<`)), ["BR-CL-08"], `BR-CL-08 CII ${c}`);
  // BR-CL-13: codes pass, common names and lower case fail; both snippets pass.
  const cls = (l) => item(`<cac:CommodityClassification><cbc:ItemClassificationCode listID="${l}">72224000-1</cbc:ItemClassificationCode></cac:CommodityClassification>`);
  for (const l of ["STI", "HS", "TST", "ZZZ"]) await expect(cls(l), [], `BR-CL-13 ${l}`);
  for (const l of ["CPV", "UNSPSC", "sti"]) await expect(cls(l), ["BR-CL-13"], `BR-CL-13 ${l}`);
  await expect(item(byId.get("BR-CL-13").ubl), [], "BR-CL-13 snippet");
  await expect(ciiProduct(byId.get("BR-CL-13").cii), [], "BR-CL-13 CII snippet");
  await expect(ciiProduct(byId.get("BR-CL-13").cii.replace('"STI"', '"CPV"')), ["BR-CL-13"], "BR-CL-13 CII CPV");
  // BR-CL-15: XI and 1A pass; UK, EL, XK, DEU and de fail.
  const origin = (c) => item(`<cac:OriginCountry><cbc:IdentificationCode>${c}</cbc:IdentificationCode></cac:OriginCountry>`);
  for (const c of ["GB", "GR", "XI", "1A"]) await expect(origin(c), [], `BR-CL-15 ${c}`);
  for (const c of ["UK", "EL", "XK", "DEU", "de"]) await expect(origin(c), ["BR-CL-15"], `BR-CL-15 ${c}`);
  await expect(item(byId.get("BR-CL-15").ubl), [], "BR-CL-15 snippet");
  await expect(ciiProduct(byId.get("BR-CL-15").cii), [], "BR-CL-15 CII snippet");
  await expect(ciiProduct(byId.get("BR-CL-15").cii.replace(">GB<", ">UK<")), ["BR-CL-15"], "BR-CL-15 CII UK");
  // BR-CL-19/20 (pages and snippets tested below, with BR-CO-20): a zero-amount allowance or charge leaves the sums alone. ZZZ is a charge code only;
  // 95 an allowance code only; no code at all passes both (the reason text carries it).
  const ac = (ind, code) => ubl.replace("<cac:TaxTotal>", `<cac:AllowanceCharge><cbc:ChargeIndicator>${ind}</cbc:ChargeIndicator>${code === null ? "" : `<cbc:AllowanceChargeReasonCode>${code}</cbc:AllowanceChargeReasonCode>`}<cbc:AllowanceChargeReason>Text</cbc:AllowanceChargeReason><cbc:Amount currencyID="EUR">0.00</cbc:Amount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:AllowanceCharge>\n  <cac:TaxTotal>`);
  for (const c of ["95", "100", "64", null]) await expect(ac("false", c), [], `BR-CL-19 ${c}`);
  for (const c of ["FC", "ZZZ", "SKONTO", "095"]) await expect(ac("false", c), ["BR-CL-19"], `BR-CL-19 ${c}`);
  for (const c of ["FC", "SAA", "ZZZ", null]) await expect(ac("true", c), [], `BR-CL-20 ${c}`);
  for (const c of ["95", "fc", "FRACHT"]) await expect(ac("true", c), ["BR-CL-20"], `BR-CL-20 ${c}`);
  // BR-CL-21: 0160 passes and so does 0088 (only the list is checked); names, 160 and 9930 fail.
  const std = (s) => item(`<cac:StandardItemIdentification><cbc:ID schemeID="${s}">4006381333931</cbc:ID></cac:StandardItemIdentification>`);
  for (const s of ["0160", "0088"]) await expect(std(s), [], `BR-CL-21 ${s}`);
  for (const s of ["GTIN", "EAN", "160", "9930"]) await expect(std(s), ["BR-CL-21"], `BR-CL-21 ${s}`);
  await expect(item(byId.get("BR-CL-21").ubl), [], "BR-CL-21 snippet");
  await expect(cii.replace("<ram:SpecifiedTradeProduct>", `<ram:SpecifiedTradeProduct>${byId.get("BR-CL-21").cii}`), [], "BR-CL-21 CII snippet");
  await expect(cii.replace("<ram:SpecifiedTradeProduct>", `<ram:SpecifiedTradeProduct>${byId.get("BR-CL-21").cii.replace('"0160"', '"GTIN"')}`), ["BR-CL-21"], "BR-CL-21 CII GTIN");
  // BR-CL-26: 0088 passes, no scheme passes; GLN, 88 and 9930 fail.
  const loc = (s) => ubl.replace("<cac:PaymentMeans>", `<cac:Delivery><cac:DeliveryLocation><cbc:ID${s === null ? "" : ` schemeID="${s}"`}>4012345000009</cbc:ID></cac:DeliveryLocation></cac:Delivery>\n  <cac:PaymentMeans>`);
  for (const s of ["0088", null]) await expect(loc(s), [], `BR-CL-26 ${s}`);
  for (const s of ["GLN", "88", "9930"]) await expect(loc(s), ["BR-CL-26"], `BR-CL-26 ${s}`);
  await expect(ubl.replace("<cac:PaymentMeans>", `${byId.get("BR-CL-26").ubl}\n  <cac:PaymentMeans>`), [], "BR-CL-26 snippet");
  const shipTo = (x) => cii.replace("<ram:ApplicableHeaderTradeDelivery/>", `<ram:ApplicableHeaderTradeDelivery>${x}</ram:ApplicableHeaderTradeDelivery>`);
  await expect(shipTo(byId.get("BR-CL-26").cii), [], "BR-CL-26 CII snippet");
  await expect(shipTo(byId.get("BR-CL-26").cii.replace('"0088"', '"GLN"')), ["BR-CL-26"], "BR-CL-26 CII GLN");
});

// BR-CL-19/20 (allowance and charge reason codes) and BR-CO-20 (line period): each claim on their pages.
test("allowance and charge reason-code pages and the line-period page hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => [...new Set((await runPlain(xml)).findings.map((f) => f.rule))].sort();
  const expect = async (xml, ids, label) => assert.deepEqual(await hits(xml), [...ids].sort(), label);
  // Zero amounts keep every total as it was, so only the reason rules can fire.
  const tax = '<cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>';
  const ac = (charge, inner, withTax = true) => `<cac:AllowanceCharge><cbc:ChargeIndicator>${charge}</cbc:ChargeIndicator>${inner}<cbc:Amount currencyID="EUR">0.00</cbc:Amount>${withTax ? tax : ""}</cac:AllowanceCharge>`;
  const code = (c) => `<cbc:AllowanceChargeReasonCode>${c}</cbc:AllowanceChargeReasonCode>`;
  const doc = (x) => ubl.replace("  <cac:TaxTotal>", `  ${x}\n  <cac:TaxTotal>`);
  const lineAnchor = '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>';
  const line = (x) => ubl.replace(lineAnchor, `${lineAnchor}${x}`);
  // BR-CL-19: the list's codes pass (95, 64, 100, padded with spaces); a charge code, a word, a leading zero fail.
  for (const c of ["95", "64", "100", "105", " 95 "]) await expect(doc(ac("false", code(c))), [], `BR-CL-19 ${c}`);
  for (const c of ["FC", "Discount", "SKONTO", "095"]) await expect(doc(ac("false", code(c))), ["BR-CL-19"], `BR-CL-19 ${c}`);
  await expect(line(ac("false", code("FC"), false)), ["BR-CL-19"], "BR-CL-19 on a line");
  const price = '<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>';
  const priceFc = ubl.replace(price, '<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount><cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReasonCode>FC</cbc:AllowanceChargeReasonCode><cbc:Amount currencyID="EUR">0.00</cbc:Amount><cbc:BaseAmount currencyID="EUR">100.00</cbc:BaseAmount></cac:AllowanceCharge></cac:Price>');
  assert.ok((await hits(priceFc)).includes("BR-CL-19"), "BR-CL-19 reads a price allowance in UBL");
  // BR-CL-20: FC, PC, SAA, ABL, ABK, ZZZ pass; lower case, an allowance code and a word fail.
  for (const c of ["FC", "PC", "SAA", "ABL", "ABK", "ZZZ"]) await expect(doc(ac("true", code(c))), [], `BR-CL-20 ${c}`);
  for (const c of ["fc", "95", "Freight"]) await expect(doc(ac("true", code(c))), ["BR-CL-20"], `BR-CL-20 ${c}`);
  await expect(line(ac("true", code("95"), false)), ["BR-CL-20"], "BR-CL-20 on a line");
  // Text alone is enough (the code is optional), and a mismatched code and text are not checked (BR-CO-05).
  await expect(doc(ac("false", "<cbc:AllowanceChargeReason>Discount</cbc:AllowanceChargeReason>")), [], "allowance text only");
  await expect(doc(ac("true", "<cbc:AllowanceChargeReason>Freight</cbc:AllowanceChargeReason>")), [], "charge text only");
  await expect(doc(ac("false", `${code("95")}<cbc:AllowanceChargeReason>Freight</cbc:AllowanceChargeReason>`)), [], "BR-CO-05 is not tested");
  // The twins: no reason at all fires the BR-33/38/42/44 page rule and its BR-CO twin together.
  await expect(doc(ac("false", "")), ["BR-33", "BR-CO-21"], "BR-33 + BR-CO-21");
  await expect(doc(ac("true", "")), ["BR-38", "BR-CO-22"], "BR-38 + BR-CO-22");
  await expect(line(ac("false", "", false)), ["BR-42", "BR-CO-23"], "BR-42 + BR-CO-23");
  await expect(line(ac("true", "", false)), ["BR-44", "BR-CO-24"], "BR-44 + BR-CO-24");
  // The pages' snippets carry real amounts (the totals then differ), but no code-list finding.
  for (const id of ["BR-CL-19", "BR-CL-20"]) assert.deepEqual((await hits(doc(byId.get(id).ubl))).filter((r) => r.startsWith("BR-CL") || r.startsWith("BR-3") || r.startsWith("BR-CO-2")), [], `${id} snippet`);
  // CII: the same lists.
  const cAc = (charge, c) => `<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>${charge}</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>0.00</ram:ActualAmount><ram:ReasonCode>${c}</ram:ReasonCode><ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>AE</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>`;
  const cDoc = (x) => cii.replace("      <ram:SpecifiedTradePaymentTerms>", `      ${x}\n      <ram:SpecifiedTradePaymentTerms>`);
  await expect(cDoc(cAc("false", "95")), [], "CII allowance 95");
  await expect(cDoc(cAc("false", "FC")), ["BR-CL-19"], "CII allowance FC");
  await expect(cDoc(cAc("true", "FC")), [], "CII charge FC");
  await expect(cDoc(cAc("true", "95")), ["BR-CL-20"], "CII charge 95");
  // BR-CO-20: an empty period or one with only a description code fails; a start, an end, or both pass.
  await expect(line("<cac:InvoicePeriod></cac:InvoicePeriod>"), ["BR-CO-20"], "BR-CO-20 empty");
  await expect(line("<cac:InvoicePeriod><cbc:DescriptionCode>35</cbc:DescriptionCode></cac:InvoicePeriod>"), ["BR-CO-20", "UBL-CR-523"], "BR-CO-20 code only");
  await expect(line("<cac:InvoicePeriod><cbc:StartDate>2026-08-01</cbc:StartDate></cac:InvoicePeriod>"), [], "BR-CO-20 start");
  await expect(line("<cac:InvoicePeriod><cbc:EndDate>2026-08-31</cbc:EndDate></cac:InvoicePeriod>"), [], "BR-CO-20 end");
  await expect(line(byId.get("BR-CO-20").ubl), [], "BR-CO-20 snippet");
  const cPeriod = (x) => cii.replace("        </ram:ApplicableTradeTax>\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>", `        </ram:ApplicableTradeTax>\n        ${x}\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>`);
  await expect(cPeriod("<ram:BillingSpecifiedPeriod></ram:BillingSpecifiedPeriod>"), ["BR-CO-20"], "BR-CO-20 CII empty");
  await expect(cPeriod(byId.get("BR-CO-20").cii), [], "BR-CO-20 CII snippet");
});

test("Peppol Netherlands (NL-R) pages' claims hold under the official Peppol rules", { skip: engine }, async () => {
  const PEPPOL = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  assert.deepEqual(rules.filter((r) => r.file === "peppol-nl.json").map((r) => r.id), ["NL-R-001", "NL-R-002", "NL-R-003", "NL-R-004", "NL-R-005", "NL-R-006", "NL-R-007", "NL-R-008", "NL-R-009"]);
  // A clean Dutch-to-Dutch Peppol invoice: both addresses complete, KVK numbers under 0106.
  const nl = example.replace(`<cbc:CustomizationID>${XR}</cbc:CustomizationID>`, `<cbc:CustomizationID>${PEPPOL}</cbc:CustomizationID>\n  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>`)
    .replaceAll("<cbc:IdentificationCode>DE<", "<cbc:IdentificationCode>NL<")
    .replace("<cbc:CityName>Hamburg</cbc:CityName>", "<cbc:StreetName>Kerkstraat 5</cbc:StreetName><cbc:CityName>Utrecht</cbc:CityName><cbc:PostalZone>3511 AB</cbc:PostalZone>")
    .replace("<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName>", '<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName><cbc:CompanyID schemeID="0106">12345678</cbc:CompanyID>')
    .replace("<cbc:RegistrationName>Customer AG</cbc:RegistrationName>", '<cbc:RegistrationName>Customer AG</cbc:RegistrationName><cbc:CompanyID schemeID="0106">87654321</cbc:CompanyID>');
  const hits = async (xml) => new Set(await fired(xml));
  const has = async (xml, id) => (await hits(xml)).has(id);
  assert.deepEqual([...(await hits(nl))], [], "the Dutch Peppol base invoice is clean");
  const buyerIn = (cc, x = nl) => x.replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cbc:IdentificationCode>NL/, `$1<cbc:IdentificationCode>${cc}`);
  const sellerIn = (cc, x = nl) => x.replace("<cbc:IdentificationCode>NL", `<cbc:IdentificationCode>${cc}`);

  // 001: a CreditNote with no billing reference fails; the snippet fixes it; a German seller is not checked.
  const credit = nl.replace('<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"', '<CreditNote xmlns="urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2"').replace("</Invoice>", "</CreditNote>")
    .replace("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>", "<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>").replace(/<cbc:DueDate>.*<\/cbc:DueDate>\n/, "")
    .replaceAll("cac:InvoiceLine>", "cac:CreditNoteLine>").replaceAll("cbc:InvoicedQuantity", "cbc:CreditedQuantity");
  assert.ok(await has(credit, "NL-R-001"));
  assert.ok(!(await has(sellerIn("DE", credit), "NL-R-001")), "seller outside NL");
  assert.deepEqual([...(await hits(credit.replace("<cac:AccountingSupplierParty>", `${byId.get("NL-R-001").ubl}\n  <cac:AccountingSupplierParty>`)))], [], "UBL snippet");
  const PEPPOLP = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8")
    .replace("<ram:ID>urn:cen.eu:en16931:2017</ram:ID>", `<ram:ID>${PEPPOL}</ram:ID>`)
    .replace("<rsm:ExchangedDocumentContext>", `<rsm:ExchangedDocumentContext><ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>${PEPPOLP}</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>`)
    .replace("<ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>", part(byId.get("NL-R-002").cii, "ram:PostalTradeAddress"));
  const ciiCredit = cii.replace("<ram:TypeCode>380</ram:TypeCode>", "<ram:TypeCode>381</ram:TypeCode>");
  assert.ok(await has(ciiCredit, "NL-R-001"), "CII 381");
  assert.ok(!(await has(ciiCredit.replace("</ram:SpecifiedTradeSettlementHeaderMonetarySummation>", `</ram:SpecifiedTradeSettlementHeaderMonetarySummation>${part(byId.get("NL-R-001").cii, "ram:InvoiceReferencedDocument")}`), "NL-R-001")), "CII snippet");
  assert.ok(!(await has(cii, "NL-R-002")), "CII snippet address");
  assert.ok(await has(cii.replace(/<ram:LineOne>.*?<\/ram:LineOne>/, ""), "NL-R-002"), "CII without LineOne");

  // 002: a missing street or post code fails, a second address line does not count, an empty element is R008.
  assert.ok(await has(nl.replace("<cbc:StreetName>Hauptstrasse 1</cbc:StreetName>", ""), "NL-R-002"));
  assert.ok(await has(nl.replace("<cbc:PostalZone>10115</cbc:PostalZone>", ""), "NL-R-002"));
  for (const alt of ["<cbc:AdditionalStreetName>Hauptstrasse 1</cbc:AdditionalStreetName>", "<cac:AddressLine><cbc:Line>Hauptstrasse 1</cbc:Line></cac:AddressLine>"]) {
    assert.ok(await has(nl.replace("<cbc:StreetName>Hauptstrasse 1</cbc:StreetName>", alt), "NL-R-002"), alt);
  }
  const emptyPc = await hits(nl.replace("<cbc:PostalZone>10115</cbc:PostalZone>", "<cbc:PostalZone></cbc:PostalZone>"));
  assert.ok(emptyPc.has("PEPPOL-EN16931-R008") && !emptyPc.has("NL-R-002"), [...emptyPc].join(","));
  assert.deepEqual([...(await hits(nl.replace(/<cac:PostalAddress>[\s\S]*?<\/cac:PostalAddress>/, byId.get("NL-R-002").ubl)))], [], "UBL snippet");

  // 003: no scheme, 0208, a VAT number fail; 0190 passes; 9 digits under 0106 is COMMON-R054; leaving it out is not checked.
  const sellerId = (v) => nl.replace('<cbc:CompanyID schemeID="0106">12345678', v);
  for (const v of ["<cbc:CompanyID>12345678", '<cbc:CompanyID schemeID="0208">12345678', "<cbc:CompanyID>NL123456789B01"]) assert.ok(await has(sellerId(v), "NL-R-003"), v);
  assert.deepEqual([...(await hits(sellerId('<cbc:CompanyID schemeID="0190">00000001234567890000')))], [], "OIN");
  const nine = await hits(sellerId('<cbc:CompanyID schemeID="0106">123456789'));
  assert.equal((await runPlain(sellerId('<cbc:CompanyID schemeID="0106">123456789'))).findings.find((f) => f.rule === "PEPPOL-COMMON-R054")?.severity ?? null, "warning", "R054 is a warning");
  assert.ok(nine.has("PEPPOL-COMMON-R054") && !nine.has("NL-R-003"), [...nine].join(","));
  assert.ok(await has(sellerId('<cbc:CompanyID schemeID="0106">'), "NL-R-003"), "empty value");
  assert.ok(!(await has(nl.replace('<cbc:CompanyID schemeID="0106">12345678</cbc:CompanyID>', ""), "NL-R-003")), "no legal id at all");
  assert.ok(!(await has(nl.replace(/<cac:PartyLegalEntity>[\s\S]*?<\/cac:PartyLegalEntity>/, byId.get("NL-R-003").ubl), "NL-R-003")), "UBL snippet");

  // 004, 005: only a Dutch buyer is checked.
  const noStreet = nl.replace("<cbc:StreetName>Kerkstraat 5</cbc:StreetName>", "");
  assert.ok(await has(noStreet, "NL-R-004"));
  assert.ok(!(await has(buyerIn("BE", noStreet), "NL-R-004")), "Belgian buyer");
  const buyerId = nl.replace('<cbc:CompanyID schemeID="0106">87654321', '<cbc:CompanyID schemeID="0208">87654321');
  assert.ok(await has(buyerId, "NL-R-005"));
  assert.ok(!(await has(buyerIn("BE", buyerId), "NL-R-005")), "Belgian buyer");
  assert.ok(!(await has(nl.replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cac:PartyLegalEntity>[\s\S]*?<\/cac:PartyLegalEntity>/, (_, h) => h + byId.get("NL-R-005").ubl), "NL-R-005")), "UBL snippet");
  assert.ok(!(await has(nl.replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cac:PostalAddress>[\s\S]*?<\/cac:PostalAddress>/, (_, h) => h + byId.get("NL-R-004").ubl), "NL-R-004")), "UBL snippet 004");

  // 006: a Dutch representative with a city only fails; the snippet passes.
  const rep = byId.get("NL-R-006").ubl;
  const withRep = (r) => nl.replace("<cac:PaymentMeans>", `${r}\n  <cac:PaymentMeans>`);
  assert.ok(await has(withRep(rep.replace(/<cbc:StreetName>.*?<\/cbc:StreetName>/, "").replace(/<cbc:PostalZone>.*?<\/cbc:PostalZone>/, "")), "NL-R-006"));
  assert.deepEqual([...(await hits(withRep(rep)))], [], "UBL snippet");

  // 007: no payment means with an amount due fails, whatever the buyer's country; nothing due passes.
  const noPm = nl.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>\n/, "");
  assert.ok(await has(noPm, "NL-R-007"));
  assert.ok(await has(buyerIn("BE", noPm), "NL-R-007"), "Belgian buyer");
  assert.ok(!(await has(noPm.replace('<cbc:PrepaidAmount currencyID="EUR">98.50<', '<cbc:PrepaidAmount currencyID="EUR">398.50<').replace('<cbc:PayableAmount currencyID="EUR">300.00<', '<cbc:PayableAmount currencyID="EUR">0.00<'), "NL-R-007")), "paid in full");

  // 008: the six codes pass (49 and 59 then need the mandate, R061); the rest fail; a Belgian buyer is not checked.
  const pm = (c, x = nl) => x.replace("<cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>", `<cbc:PaymentMeansCode>${c}</cbc:PaymentMeansCode>`);
  for (const c of ["30", "48", "49", "57", "58", "59"]) assert.ok(!(await has(pm(c), "NL-R-008")), c);
  for (const c of ["49", "59"]) assert.ok(await has(pm(c), "PEPPOL-EN16931-R061"), c);
  for (const c of ["1", "10", "31", "42", "97", "ZZZ"]) assert.ok(await has(pm(c), "NL-R-008"), c);
  assert.ok(!(await has(pm("31", buyerIn("BE")), "NL-R-008")), "Belgian buyer");
  const ciiNl = cii.replace("<ram:PostalTradeAddress><ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>", "<ram:PostalTradeAddress><ram:PostcodeCode>3511 AB</ram:PostcodeCode><ram:LineOne>Kerkstraat 5</ram:LineOne><ram:CityName>Utrecht</ram:CityName><ram:CountryID>NL</ram:CountryID></ram:PostalTradeAddress>");
  assert.ok(!(await has(ciiNl, "NL-R-004")), "CII Dutch buyer with a full address");
  assert.ok(await has(ciiNl.replace("<ram:TypeCode>58</ram:TypeCode>", "<ram:TypeCode>31</ram:TypeCode>"), "NL-R-008"), "CII 31");
  assert.ok(!(await has(ciiNl.replace(/<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, byId.get("NL-R-008").cii), "NL-R-008")), "CII snippet");

  // 009: an order line reference needs the document's order reference.
  const olr = nl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    ${part(byId.get("NL-R-009").ubl, "cac:OrderLineReference")}\n    <cac:Item>`);
  assert.ok(await has(olr, "NL-R-009"));
  assert.deepEqual([...(await hits(olr.replace("<cac:AccountingSupplierParty>", `${part(byId.get("NL-R-009").ubl, "cac:OrderReference")}\n  <cac:AccountingSupplierParty>`)))], [], "UBL snippet");
});

test("tax representative, VAT breakdown, card, currency, delivery and BR-CO pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const batchF = rules.filter((r) => r.file === "en16931-g.json").map((r) => r.id).sort();
  assert.deepEqual(batchF, ["BR-18", "BR-19", "BR-20", "BR-28", "BR-45", "BR-46", "BR-47", "BR-51", "BR-52", "BR-53", "BR-54", "BR-56", "BR-57",
    "BR-CO-05", "BR-CO-06", "BR-CO-07", "BR-CO-08", "BR-CO-21", "BR-CO-22", "BR-CO-23", "BR-CO-24"]);
  // With this batch every BR and BR-CO rule of the core set has a page (the VAT-category, BR-CL and BR-DEC ones not all yet).
  const core = new Set();
  for (const set of SOURCES.en16931.sets) for (const id of officialChecks(set).keys()) if (/^BR-(\d+|CO-\d+)$/.test(id)) core.add(id);
  const ids = new Set(rules.map((r) => r.id));
  assert.deepEqual([...core].filter((id) => !ids.has(id)).sort(), [], "a core BR-nn or BR-CO rule has no page");

  // Seller tax representative (BR-18, -19, -20, -56): the snippet is clean in both syntaxes; each gap fires what its page says.
  const rep = byId.get("BR-18");
  for (const id of ["BR-19", "BR-20", "BR-56"]) { assert.equal(byId.get(id).ubl, rep.ubl, `${id} shares the UBL snippet`); assert.equal(byId.get(id).cii, rep.cii, `${id} shares the CII snippet`); }
  const uRep = (s) => ubl.replace("<cac:PaymentMeans>", `${s}\n  <cac:PaymentMeans>`);
  const cRep = (s) => cii.replace("</ram:BuyerTradeParty>", `</ram:BuyerTradeParty>\n      ${s}`);
  await expect(uRep(rep.ubl), [], "tax representative UBL snippet");
  await expect(cRep(rep.cii), [], "tax representative CII snippet");
  await expect(uRep(rep.ubl.replace("<cbc:Name>Tax Rep SARL</cbc:Name>", "<cbc:Name> </cbc:Name>")), ["BR-18"], "BR-18: spaces only");
  await expect(cRep(rep.cii.replace("<ram:Name>Tax Rep SARL</ram:Name>", "")), ["BR-18"], "BR-18 CII");
  await expect(uRep(rep.ubl.replace(/\n\s*<cac:PostalAddress>[\s\S]*?<\/cac:PostalAddress>/, "")), ["BR-19"], "BR-19 alone in UBL");
  await expect(cRep(rep.cii.replace(/\n\s*<ram:PostalTradeAddress>[\s\S]*?<\/ram:PostalTradeAddress>/, "")), ["BR-19", "BR-20"], "BR-19 with BR-20 in CII");
  await expect(uRep(rep.ubl.replace(/\n\s*<cac:Country>.*<\/cac:Country>/, "")), ["BR-20"], "BR-20");
  await expect(uRep(rep.ubl.replace("<cbc:IdentificationCode>FR</cbc:IdentificationCode>", "<cbc:IdentificationCode></cbc:IdentificationCode>")), ["BR-20", "BR-CL-14"], "BR-20: an empty code also fails BR-CL-14");
  await expect(cRep(rep.cii.replace(/\n\s*<ram:CountryID>FR<\/ram:CountryID>/, "")), ["BR-20"], "BR-20 CII");
  await expect(uRep(rep.ubl.replace(/\n\s*<cac:PartyTaxScheme>[\s\S]*?<\/cac:PartyTaxScheme>/, "")), ["BR-56"], "BR-56");
  await expect(uRep(rep.ubl.replace("<cac:TaxScheme><cbc:ID>VAT</cbc:ID>", "<cac:TaxScheme><cbc:ID>FC</cbc:ID>")), ["BR-56"], "BR-56: another tax scheme");
  await expect(uRep(rep.ubl.replace("<cbc:CompanyID>FR61954506077</cbc:CompanyID>", "<cbc:CompanyID></cbc:CompanyID>")), ["BR-CO-09"], "UBL: an empty number passes BR-56, fails BR-CO-09");
  await expect(cRep(rep.cii.replace('schemeID="VA">FR61954506077', 'schemeID="FC">FR61954506077')), ["BR-56"], "BR-56 CII: schemeID FC");
  await expect(cRep(rep.cii.replace('schemeID="VA">FR61954506077', 'schemeID="VA">')), ["BR-56", "BR-CO-09"], "BR-56 CII: empty");

  // BR-28: a negative gross price fails; zero passes; EN 16931 does not check gross less discount against net.
  const p1 = '<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>';
  const gross = byId.get("BR-28");
  await expect(ubl.replace(p1, gross.ubl), [], "BR-28 UBL snippet");
  await expect(ubl.replace(p1, gross.ubl.replace(">120.00<", ">-120.00<")), ["BR-28"], "BR-28");
  await expect(ubl.replace(p1, gross.ubl.replace(">120.00<", ">0.00<")), [], "BR-28: zero passes");
  await expect(ubl.replace(p1, gross.ubl.replace(">120.00<", ">150.00<")), [], "BR-28 page: 150.00 less 20.00 next to 100.00 passes EN 16931");
  const ciiAgreement = /<ram:SpecifiedLineTradeAgreement>[\s\S]*?<\/ram:SpecifiedLineTradeAgreement>/;
  await expect(cii.replace(ciiAgreement, gross.cii), [], "BR-28 CII snippet");
  await expect(cii.replace(ciiAgreement, gross.cii.replace(">30.00<", ">-30.00<")), ["BR-28"], "BR-28 CII");
  for (const set of ["peppol-ubl"]) {
    const ids = new Set();
    for (const p of JSON.parse(fs.readFileSync(new URL(`../plain/${set}.json`, import.meta.url), "utf8")).patterns) for (const r of p.rules) for (const c of r.checks) if (/Gross price - Allowance amount/.test(c.text)) ids.add(c.id);
    assert.deepEqual([...ids], ["PEPPOL-EN16931-R046"], "the Peppol rule the BR-28 page names");
  }

  // VAT breakdown (BR-45, -46, -47): the companions differ by syntax as the pages say.
  const bd = byId.get("BR-45");
  for (const id of ["BR-46", "BR-47"]) { assert.equal(byId.get(id).ubl, bd.ubl); assert.equal(byId.get(id).cii, bd.cii); }
  const sub19 = /<cac:TaxSubtotal>\s*<cbc:TaxableAmount currencyID="EUR">200.00[\s\S]*?<\/cac:TaxSubtotal>/;
  const ciiTax = /<ram:ApplicableTradeTax>\s*<ram:CalculatedAmount>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  const uBd = (f) => ubl.replace(sub19, f(bd.ubl));
  const cBd = (f) => cii.replace(ciiTax, f(bd.cii));
  await expect(uBd((s) => s), [], "breakdown UBL snippet");
  await expect(cBd((s) => s), [], "breakdown CII snippet");
  await expect(uBd((s) => s.replace(/\n\s*<cbc:TaxableAmount[^\n]*/, "")), ["BR-45", "BR-CO-17", "BR-S-08", "BR-S-09"], "BR-45 UBL");
  await expect(cBd((s) => s.replace(/\n\s*<ram:BasisAmount>[^\n]*/, "")), ["BR-45", "BR-AE-08"], "BR-45 CII");
  await expect(uBd((s) => s.replace(/\n\s*<cbc:TaxAmount[^\n]*/, "")), ["BR-46", "BR-CO-14", "BR-CO-17", "BR-S-09"], "BR-46 UBL");
  await expect(cBd((s) => s.replace(/\n\s*<ram:CalculatedAmount>[^\n]*/, "")), ["BR-46", "BR-AE-09", "BR-CO-17"], "BR-46 CII: a 0.00 amount left out");
  await expect(uBd((s) => s.replace(/\n\s*<cbc:ID>S<\/cbc:ID>/, "")), ["BR-47"], "BR-47 UBL");
  await expect(uBd((s) => s.replace("<cac:TaxScheme><cbc:ID>VAT</cbc:ID>", "<cac:TaxScheme><cbc:ID>GST</cbc:ID>")), ["BR-47", "BR-48", "BR-CO-17"], "BR-47 UBL: another tax scheme");
  await expect(uBd((s) => s.replace("<cac:TaxScheme><cbc:ID>VAT</cbc:ID>", "<cac:TaxScheme><cbc:ID>vat</cbc:ID>")), [], "BR-47 UBL: vat in lower case passes");
  await expect(cBd((s) => s.replace(/\n\s*<ram:CategoryCode>AE<\/ram:CategoryCode>/, "")), ["BR-47", "BR-AE-01"], "BR-47 CII");

  // BR-51: at most 10 characters, masked or not; the last four digits pass.
  const card = byId.get("BR-51");
  const uCard = (pan) => ubl.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>/, card.ubl.replace(">1111<", `>${pan}<`));
  await expect(uCard("1111"), [], "BR-51 UBL snippet");
  await expect(uCard("4111111111111111"), ["BR-51"], "BR-51 full number");
  await expect(uCard("411111******1111"), ["BR-51"], "BR-51 masked number");
  await expect(uCard("4111111111"), [], "BR-51: 10 characters pass");
  const cCard = (pan) => cii.replace(/<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, card.cii.replace(">1111<", `>${pan}<`));
  await expect(cCard("1111"), [], "BR-51 CII snippet");
  await expect(cCard("4111111111111111"), ["BR-51"], "BR-51 CII");
  assert.ok(card.en.meaning.includes("BT-87") && card.terms.includes("BT-87"), "the card number is BT-87");
  // The two syntaxes disagree, as the page says: UBL warns and names BT-87, CII is fatal and names BT-97.
  assert.deepEqual(["en16931-ubl", "en16931-cii"].map((set) => { const c = officialChecks(set).get("BR-51")[0]; return [c.flag, c.text.match(/\(BT-\d+\)/)[0]]; }), [["warning", "(BT-87)"], ["fatal", "(BT-97)"]]);

  // BR-52: an empty or missing reference fails.
  const adr = byId.get("BR-52");
  const uAdr = (s) => ubl.replace("<cac:AccountingSupplierParty>", `${s}\n  <cac:AccountingSupplierParty>`);
  await expect(uAdr(adr.ubl), [], "BR-52 UBL snippet");
  await expect(uAdr(adr.ubl.replace("<cbc:ID>Timesheet-2026-08</cbc:ID>", "<cbc:ID></cbc:ID>")), ["BR-52"], "BR-52 empty");
  await expect(uAdr(adr.ubl.replace(/\n\s*<cbc:ID>Timesheet-2026-08<\/cbc:ID>/, "")), ["BR-52"], "BR-52 missing");
  await expect(cRep(adr.cii), [], "BR-52 CII snippet");
  await expect(cRep(adr.cii.replace("Timesheet-2026-08", "")), ["BR-52"], "BR-52 CII empty");

  // BR-53: UBL accepts a tax currency equal to the invoice currency; CII refuses it, and adds BR-DEC-15 when the amount is missing.
  const tc = byId.get("BR-53");
  const [, uCode, uTotal] = tc.ubl.match(/^(<cbc:TaxCurrencyCode>.*<\/cbc:TaxCurrencyCode>)[\s\S]*?(<cac:TaxTotal>[\s\S]*<\/cac:TaxTotal>)$/);
  const withCode = (code) => ubl.replace("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>", `<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>\n  ${code}`);
  await expect(withCode(uCode), ["BR-53"], "BR-53 UBL");
  await expect(withCode(uCode).replace("</cac:TaxTotal>", `</cac:TaxTotal>\n  ${uTotal}`), [], "BR-53 UBL snippet");
  await expect(withCode("<cbc:TaxCurrencyCode>EUR</cbc:TaxCurrencyCode>"), [], "BR-53 UBL: the invoice currency passes");
  const cCode = (code) => cii.replace("<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", `${code}\n      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>`);
  await expect(cCode("<ram:TaxCurrencyCode>PLN</ram:TaxCurrencyCode>"), ["BR-53", "BR-DEC-15"], "BR-53 CII with BR-DEC-15");
  await expect(cCode("<ram:TaxCurrencyCode>EUR</ram:TaxCurrencyCode>"), ["BR-53"], "BR-53 CII: the invoice currency fails");
  await expect(cCode("<ram:TaxCurrencyCode>PLN</ram:TaxCurrencyCode>").replace('<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>', '<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>\n        <ram:TaxTotalAmount currencyID="PLN">0.00</ram:TaxTotalAmount>'), [], "BR-53 CII: both totals");
  assert.match(tc.cii, /<ram:TaxTotalAmount currencyID="EUR">[\s\S]*<ram:TaxTotalAmount currencyID="PLN">/);

  // BR-54: both elements needed; an empty value passes; CII adds CII-SR-072.
  const at = byId.get("BR-54");
  const uAt = (s) => ubl.replace('</cac:ClassifiedTaxCategory>\n    </cac:Item>\n    <cac:Price><cbc:PriceAmount currencyID="EUR">100.00', `</cac:ClassifiedTaxCategory>\n      ${s}\n    </cac:Item>\n    <cac:Price><cbc:PriceAmount currencyID="EUR">100.00`);
  await expect(uAt(at.ubl), [], "BR-54 UBL snippet");
  await expect(uAt(at.ubl.replace(/\n\s*<cbc:Value>Black<\/cbc:Value>/, "")), ["BR-54"], "BR-54 no value");
  await expect(uAt(at.ubl.replace(/\n\s*<cbc:Name>Colour<\/cbc:Name>/, "")), ["BR-54"], "BR-54 no name");
  await expect(uAt(at.ubl.replace("<cbc:Value>Black</cbc:Value>", "<cbc:Value></cbc:Value>")), [], "BR-54: an empty value passes");
  const cAt = (s) => cii.replace("<ram:Name>Software integration hours</ram:Name>", `<ram:Name>Software integration hours</ram:Name>${s}`);
  await expect(cAt(at.cii), [], "BR-54 CII snippet");
  await expect(cAt(at.cii.replace(/\n\s*<ram:Value>Black<\/ram:Value>/, "")), ["BR-54", "CII-SR-072"], "BR-54 CII with CII-SR-072");

  // BR-57: UBL checks only the element; CII also an empty code; a ship-to party without an address passes.
  const dl = byId.get("BR-57");
  const uDel = (s) => ubl.replace("<cac:PaymentMeans>", `${s}\n  <cac:PaymentMeans>`);
  await expect(uDel(dl.ubl), [], "BR-57 UBL snippet");
  await expect(uDel(dl.ubl.replace(/\n\s*<cac:Country>.*<\/cac:Country>/, "")), ["BR-57"], "BR-57");
  await expect(uDel(dl.ubl.replace("<cbc:IdentificationCode>DE</cbc:IdentificationCode>", "<cbc:IdentificationCode></cbc:IdentificationCode>")), ["BR-CL-14"], "BR-57 page: UBL empty code is BR-CL-14");
  const cDel = (s) => cii.replace("<ram:ApplicableHeaderTradeDelivery/>", s);
  await expect(cDel(dl.cii), [], "BR-57 CII snippet");
  await expect(cDel(dl.cii.replace(/\n\s*<ram:CountryID>DE<\/ram:CountryID>/, "")), ["BR-57"], "BR-57 CII");
  await expect(cDel(dl.cii.replace("<ram:CountryID>DE</ram:CountryID>", "<ram:CountryID></ram:CountryID>")), ["BR-57", "BR-CL-14"], "BR-57 CII empty code");
  await expect(cDel(dl.cii.replace(/\n\s*<ram:PostalTradeAddress>[\s\S]*?<\/ram:PostalTradeAddress>/, "")), [], "BR-57 CII: no address passes");

  // BR-CO-20: an empty line period fails, one date passes; the snippet is clean in both syntaxes.
  const lp = byId.get("BR-CO-20");
  const uLp = (s) => ubl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    ${s}\n    <cac:Item>`);
  await expect(uLp(lp.ubl), [], "BR-CO-20 UBL snippet");
  await expect(uLp("<cac:InvoicePeriod></cac:InvoicePeriod>"), ["BR-CO-20"], "BR-CO-20");
  await expect(uLp(lp.ubl.replace(/\n\s*<cbc:EndDate>.*<\/cbc:EndDate>/, "")), [], "BR-CO-20: a start date alone passes");
  const cLp = (s) => cii.replace("<ram:SpecifiedTradeSettlementLineMonetarySummation>", `${s}\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>`);
  await expect(cLp(lp.cii), [], "BR-CO-20 CII snippet");
  await expect(cLp("<ram:BillingSpecifiedPeriod></ram:BillingSpecifiedPeriod>"), ["BR-CO-20"], "BR-CO-20 CII");

  // BR-CO-05 to -08 never fire (the allowance test above asserts their test is true()); each names the rule that does,
  // and BR-CO-21 to -24 share their twins' snippets (their firing together is asserted in the allowance test above).
  const twins = { "BR-CO-05": "BR-33", "BR-CO-06": "BR-36", "BR-CO-07": "BR-41", "BR-CO-08": "BR-43", "BR-CO-21": "BR-33", "BR-CO-22": "BR-38", "BR-CO-23": "BR-42", "BR-CO-24": "BR-44" };
  for (const [id, twin] of Object.entries(twins)) {
    assert.equal(byId.get(id).ubl, byId.get(twin).ubl, `${id} shows ${twin}'s UBL snippet`);
    assert.equal(byId.get(id).cii, byId.get(twin).cii, `${id} shows ${twin}'s CII snippet`);
  }
  for (const id of ["BR-CO-05", "BR-CO-06", "BR-CO-07", "BR-CO-08"]) for (const lang of langsOf(byId.get(id))) assert.match(byId.get(id)[lang].meaning, /true\(\)/, `${id}/${lang} says the test is true()`);
});

test("decimal (BR-DEC) pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => [...new Set((await runPlain(xml)).findings.map((f) => f.rule))].sort();
  const expect = async (xml, ids, label) => assert.deepEqual(await hits(xml), [...ids].sort(), label);
  const R = (s, a, b) => { assert.ok(s.includes(a), `anchor missing: ${a}`); return s.replace(a, b); };
  const decF = rules.filter((r) => r.file === "en16931-f.json").map((r) => r.id);
  // Every BR-DEC rule in the official set has a page (BR-DEC-23 is in en16931.json).
  const all = new Set();
  for (const set of SOURCES.en16931.sets) for (const id of officialChecks(set).keys()) if (id.startsWith("BR-DEC-")) all.add(id);
  assert.deepEqual([...all].filter((id) => !byId.has(id)).sort(), []);
  assert.equal(decF.length, 20);
  // Totals: a trailing zero (same value, so no sum rule breaks) fires the rule and UBL-DT-01.
  const tot = { "BR-DEC-09": ["LineExtensionAmount", "350.00"], "BR-DEC-10": ["AllowanceTotalAmount", "0.00"], "BR-DEC-11": ["ChargeTotalAmount", "0.00"],
    "BR-DEC-12": ["TaxExclusiveAmount", "350.00"], "BR-DEC-14": ["TaxInclusiveAmount", "398.50"], "BR-DEC-16": ["PrepaidAmount", "98.50"],
    "BR-DEC-17": ["PayableRoundingAmount", "0.00"], "BR-DEC-18": ["PayableAmount", "300.00"],
    "BR-DEC-19": ["TaxableAmount", "200.00"], "BR-DEC-20": ["TaxAmount", "38.00"] };
  for (const [id, [el, v]] of Object.entries(tot)) await expect(R(ubl, `<cbc:${el} currencyID="EUR">${v}<`, `<cbc:${el} currencyID="EUR">${v}0<`), [id, "UBL-DT-01"], `${id} trailing zero`);
  await expect(R(cii, "<ram:LineTotalAmount>250.00</ram:LineTotalAmount>\n        <ram:AllowanceTotalAmount>", "<ram:LineTotalAmount>250.000</ram:LineTotalAmount>\n        <ram:AllowanceTotalAmount>"), ["BR-DEC-09"], "CII BR-DEC-09 counts characters");
  await expect(R(cii, "<ram:BasisAmount>250.00</ram:BasisAmount>", "<ram:BasisAmount>250.000</ram:BasisAmount>"), ["BR-DEC-19"], "CII BR-DEC-19");
  await expect(R(cii, "<ram:CalculatedAmount>0.00</ram:CalculatedAmount>", "<ram:CalculatedAmount>0.000</ram:CalculatedAmount>"), ["BR-DEC-20"], "CII BR-DEC-20");
  // BR-DEC-13: never fires in UBL (UBL-DT-01 does); in CII it compares values, so 0.000 passes and 0.005 fails.
  await expect(R(ubl, '<cbc:TaxAmount currencyID="EUR">48.50<', '<cbc:TaxAmount currencyID="EUR">48.500<'), ["UBL-DT-01"], "UBL BR-DEC-13 silent, trailing zero");
  await expect(R(ubl, '<cbc:TaxAmount currencyID="EUR">48.50<', '<cbc:TaxAmount currencyID="EUR">48.505<'), ["BR-CO-14", "BR-CO-15", "UBL-DT-01"], "UBL BR-DEC-13 silent, real third decimal");
  const ciiTax = (v) => R(cii, '<ram:TaxTotalAmount currencyID="EUR">0.00<', `<ram:TaxTotalAmount currencyID="EUR">${v}<`);
  await expect(ciiTax("0.000"), [], "CII BR-DEC-13 passes 0.000");
  await expect(ciiTax("0.005"), ["BR-CO-14", "BR-DEC-13"], "CII BR-DEC-13 fails 0.005");
  // BR-DEC-15: the same, for the VAT total in the accounting currency.
  const ubl15 = (v) => R(R(ubl, "<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>", "<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cbc:TaxCurrencyCode>CHF</cbc:TaxCurrencyCode>"), "</cac:TaxTotal>", `</cac:TaxTotal>\n  <cac:TaxTotal><cbc:TaxAmount currencyID="CHF">${v}</cbc:TaxAmount></cac:TaxTotal>`);
  await expect(ubl15("45.65"), [], "UBL BT-111 snippet values");
  await expect(ubl15("45.6482"), ["UBL-DT-01"], "UBL BR-DEC-15 silent");
  const cii15 = (v) => R(R(cii, "<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", "<ram:TaxCurrencyCode>CHF</ram:TaxCurrencyCode><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>"), '<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>', `<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount><ram:TaxTotalAmount currencyID="CHF">${v}</ram:TaxTotalAmount>`);
  await expect(cii15("45.640"), [], "CII BR-DEC-15 passes a trailing zero");
  await expect(cii15("45.6482"), ["BR-DEC-15"], "CII BR-DEC-15 fails a real third decimal");
  await expect(R(cii, "<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", "<ram:TaxCurrencyCode>CHF</ram:TaxCurrencyCode><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>"), ["BR-53", "BR-DEC-15"], "CII BR-DEC-15 also fires with BT-6 and no BT-111");
  // Allowances and charges: the snippets pass the decimal rules; a third decimal in amount or base fires its rule.
  const docAc = (x) => R(ubl, "<cac:TaxTotal>", `${x}\n  <cac:TaxTotal>`);
  const lineAc = (x) => R(ubl, "<cac:Item>", `${x}\n    <cac:Item>`);
  const dec = (ids) => ids.filter((id) => id.startsWith("BR-DEC") || id === "UBL-DT-01");
  const cases = [["BR-DEC-01", "BR-DEC-02", docAc], ["BR-DEC-05", "BR-DEC-06", docAc], ["BR-DEC-24", "BR-DEC-25", lineAc], ["BR-DEC-27", "BR-DEC-28", lineAc]];
  for (const [amt, base, put] of cases) {
    for (const id of [amt, base]) assert.deepEqual(dec(await hits(put(byId.get(id).ubl))), [], `${id} snippet`);
    const s = byId.get(amt).ubl;
    const am = s.match(/<cbc:Amount currencyID="EUR">([\d.]+)</)[1];
    const bm = s.match(/<cbc:BaseAmount currencyID="EUR">([\d.]+)</)[1];
    assert.deepEqual(dec(await hits(put(s.replace(`>${am}<`, `>${am}0<`)))), [amt, "UBL-DT-01"], `${amt} fires`);
    assert.deepEqual(dec(await hits(put(s.replace(`>${bm}<`, `>${bm}0<`)))), [base, "UBL-DT-01"], `${base} fires`);
  }
  // The totals and VAT-breakdown snippets put back make the file clean.
  await expect(R(ubl, ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0], byId.get("BR-DEC-09").ubl), [], "totals snippet");
  await expect(R(cii, cii.match(/<ram:SpecifiedTradeSettlementHeaderMonetarySummation>[\s\S]*?<\/ram:SpecifiedTradeSettlementHeaderMonetarySummation>/)[0], byId.get("BR-DEC-09").cii.replace(/350\.00/g, "250.00").replace(/48\.50/g, "0.00").replace(/398\.50/g, "250.00").replace(/98\.50/g, "0.00").replace(/300\.00/g, "250.00")), [], "CII totals snippet, the base invoice's figures");
  // The worked examples in the text are right: 3 % of 1234.56, 10 % of 28.88, 2.5 % of 123.45, 19 % of 255.29, a third of 398.50.
  const r2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
  assert.equal(r2(1234.56 * 0.03), "37.04"); assert.equal(r2(7 * 4.125 + 1e-9), "28.88"); assert.equal(r2(28.88 * 0.1), "2.89");
  assert.equal(r2(123.45 * 0.025), "3.09"); assert.equal(r2(123.45 - 3.09), "120.36"); assert.equal(r2(123.45 + 3.09), "126.54");
  assert.equal(r2(255.29 * 0.19), "48.51"); assert.equal((255.29 * 0.19).toFixed(4), "48.5051"); assert.equal(r2(398.5 / 3), "132.83");
  assert.equal((48.5 * 0.9412).toFixed(4), "45.6482"); assert.equal((1234.56 * 0.03).toFixed(4), "37.0368"); assert.equal((123.45 * 0.025).toFixed(5), "3.08625");
});
