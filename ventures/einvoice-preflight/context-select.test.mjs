// The context-selection shortcuts in plain-schematron.mjs (perf pass 2026-12-05,
// docs/history/einvoice-preflight-context-select-perf-2026-12-05.md) must give the same
// nodes, findings and skipped rules as plain //(context) did.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { contextNames, contextSelect, createPlainRunner } from "./plain-schematron.mjs";

const req = createRequire(import.meta.url);
let fontoxpath, slimdom;
try { fontoxpath = req("fontoxpath"); slimdom = req("slimdom"); } catch { /* skipped below */ }
const skip = !fontoxpath && "npm i --no-save slimdom fontoxpath";

test("an all-absolute union is selected once, anything else from every node", () => {
  assert.equal(contextSelect("/a:X/b:Y"), "/a:X/b:Y");
  assert.equal(contextSelect("(/a:X | /b:Y)[c:Z = 'q|r']"), "(/a:X | /b:Y)[c:Z = 'q|r']");
  assert.equal(contextSelect("(/a:X[p] | /b:Y)/c:Z"), "(/a:X[p] | /b:Y)/c:Z");
  assert.equal(contextSelect("(/a:X | b:Y)[1]"), "//((/a:X | b:Y)[1])", "one relative branch");
  assert.equal(contextSelect("a:X"), "//(a:X)");
  assert.equal(contextSelect("(/a:X) and b:Y"), "//((/a:X) and b:Y)", "not a path");
  assert.equal(contextSelect("(/a:X || /b:Y)"), "//((/a:X || /b:Y))", "string concatenation");
});

test("the names a context's leading steps require, per union branch", () => {
  assert.deepEqual(contextNames("cac:A/cbc:B[cbc:C = 'x'] | /ubl:Invoice//cac:D"), [
    { branch: "cac:A/cbc:B[cbc:C = 'x']", names: [["cac", "A"], ["cbc", "B"]] },
    { branch: "/ubl:Invoice//cac:D", names: [["ubl", "Invoice"], ["cac", "D"]] },
  ]);
  assert.deepEqual(contextNames("cac:A/*/cbc:B"), [{ branch: "cac:A/*/cbc:B", names: [["cac", "A"]] }], "stops at a wildcard");
  assert.deepEqual(contextNames("cac:A/fn:string(.)"), [{ branch: "cac:A/fn:string(.)", names: [["cac", "A"]] }], "a function call is no name");
  assert.deepEqual(contextNames("@schemeID | cac:A"), [{ branch: "@schemeID", names: null }, { branch: "cac:A", names: [["cac", "A"]] }]);
  assert.deepEqual(contextNames("ancestor::cac:A"), [{ branch: "ancestor::cac:A", names: null }]);
  assert.equal(contextNames("cac:A and cac:B"), null);
});

const NS = { a: "urn:a", b: "urn:b", missing: undefined };
const runner = () => createPlainRunner({ fontoxpath, parseXml: (x) => slimdom.parseXmlDocument(x) });
const check = (id, t) => ({ kind: "assert", id, flag: "fatal", test: t, text: `[${id}] ${id}` });
const set = (context, ...checks) => ({ ns: NS, prolog: "", patterns: [{ id: "p", rules: [{ context, checks }] }] });

test("a branch naming an absent element is left out, and a static error is still a skipped rule", { skip }, () => {
  const r = runner();
  const doc = slimdom.parseXmlDocument('<a:R xmlns:a="urn:a"><a:X>1</a:X><a:X>x</a:X></a:R>');
  const run = (rules) => { const out = r.runRules(rules, doc); return { found: out.map((f) => `${f.rule} ${f.path}`), skipped: out.skipped, castFailed: !!out.castFailed }; };
  // the absent branch b:Q is dropped; the live branch still finds both a:X
  assert.deepEqual(run(set("b:Q[xs:decimal(.) > 0] | a:X", check("T1", "false()"))).found, ["T1 /R[1]/X[1]", "T1 /R[1]/X[2]"]);
  // a context naming only absent elements selects nothing and casts nothing
  assert.deepEqual(run(set("b:Q[xs:decimal(.) > 0]", check("T2", "false()"))), { found: [], skipped: [], castFailed: false });
  // a context that fontoxpath refuses (an unknown function) is skipped as before, absent element or not
  assert.deepEqual(run(set("b:Q[a:nope(.)]", check("T3", "false()"))).skipped, ["T3"]);
  // a predicate on a present element still casts, and the cast failure is still reported
  assert.deepEqual(run(set("a:X[xs:decimal(.) > 0]/b:Q", check("T4", "false()"))), { found: [], skipped: ["T4"], castFailed: true });
  // an unbound prefix is not a name we can look for: evaluated, and skipped as before
  assert.deepEqual(run(set("missing:Q", check("T5", "false()"))).skipped, ["T5"]);
});

test("with and without the shortcuts, every example gets the same report", { skip }, async () => {
  const parseXml = (x) => slimdom.parseXmlDocument(x);
  const fast = createPlainRunner({ fontoxpath, parseXml });
  const plain = createPlainRunner({ fontoxpath, parseXml, contextShortcuts: false });
  const cache = new Map();
  const load = async (f) => {
    if (!cache.has(f)) { try { cache.set(f, JSON.parse(readFileSync(new URL(`./plain/${f}`, import.meta.url), "utf8"))); } catch { cache.set(f, null); } }
    return cache.get(f);
  };
  const examples = new URL("./examples/", import.meta.url);
  let compared = 0;
  // XRechnung (UBL, CII), Peppol, CIUS-RO and a defective file, each a different set of rule sets
  for (const name of ["ubl-invoice-with-defects.xml", "xrechnung-cii-credit-note-with-defects.xml", "peppol-credit-note.xml", "ro-invoice.xml"]) {
    const xml = readFileSync(new URL(name, examples), "utf8");
    const was = await plain.run(xml, load);
    assert.equal(was.status, "ok", name);
    assert.deepEqual(await fast.run(xml, load), was, name);
    compared++;
  }
  // a French invoice with the BR-FR add-on, and the same file with a no-break space (cast failure)
  const fr = readFileSync(new URL("ubl-invoice.xml", examples), "utf8");
  for (const xml of [fr, fr.replace(/(<cbc:PayableAmount[^>]*>)/, "$1 ")]) {
    assert.deepEqual(await fast.run(xml, load, { profile: "france" }), await plain.run(xml, load, { profile: "france" }));
    compared++;
  }
  assert.equal(compared, 6);
});
