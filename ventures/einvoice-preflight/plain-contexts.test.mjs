// The two context shortcuts in plain-schematron.mjs (2026-12-04,
// docs/history/einvoice-plain-contexts-perf-2026-12-04.md) select exactly what the
// plain `//(context)` form selects: a bracketed absolute context is evaluated once
// instead of once per node, and a context whose every branch needs an element the
// invoice lacks is not evaluated at all.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { plainAvailable } from "./plain-node.mjs";
import { absoluteGroup, createPlainRunner, requiredNames } from "./plain-schematron.mjs";

const skip = !plainAvailable() && "npm i --no-save slimdom fontoxpath (rules are in ./plain/)";
const here = new URL("./", import.meta.url);
const ruleSets = readdirSync(new URL("plain/", here))
  .filter((f) => f.endsWith(".json"))
  .map((f) => [f, JSON.parse(readFileSync(new URL(`plain/${f}`, here), "utf8"))])
  .filter(([, d]) => d.patterns);
const contexts = ruleSets.flatMap(([f, d]) => d.patterns.flatMap((p) => p.rules.map((r) => ({ file: f, ns: d.ns, context: r.context }))));

test("absoluteGroup: a bracketed union of /-rooted paths, then only predicates and steps", () => {
  assert.equal(absoluteGroup("(/ubl:Invoice | /cn:CreditNote)"), true);
  assert.equal(absoluteGroup("(/a:X/b:Y[c:Z = '1'] |/a:W/b:Y)[root(.)/x:Q = 'DE']"), true);
  assert.equal(absoluteGroup("(/a:X[p:Q = 'a|b'] | /a:W)/b:Y/@id"), true);
  assert.equal(absoluteGroup("(//a:X)"), true);
  assert.equal(absoluteGroup("(a:X | /a:W)"), false, "a relative branch");
  assert.equal(absoluteGroup("(/a:X | /a:W) | b:Y"), false, "a relative union after the group");
  assert.equal(absoluteGroup("(/a:X) and b:Y"), false, "an operator after the group");
  assert.equal(absoluteGroup("(/a:X*b:Y)"), false, "multiplication, not a name test");
  assert.equal(absoluteGroup("(/a:X | /a:W)/(b:Y | c:Z)"), false, "a bracketed step is left to the slow form");
  assert.equal(absoluteGroup("/a:X"), false, "already absolute: not this shortcut's case");
});

test("requiredNames: names met before the first predicate, per branch; null when not a bare path", () => {
  const ns = { a: "urn:a", b: "urn:b" };
  assert.deepEqual(requiredNames("a:X/b:Y", ns), [["urn:a X", "urn:b Y"]]);
  assert.deepEqual(requiredNames("a:X | //a:W/@id", ns), [["urn:a X"], ["urn:a W"]]);
  assert.deepEqual(requiredNames("a:X[b:Q = 'x|y']/b:Y", ns), [["urn:a X"]], "b:Y comes after a predicate that may throw");
  assert.deepEqual(requiredNames("/a:X/a:*/b:Y", ns), [["urn:a X", "urn:b Y"]]);
  assert.equal(requiredNames("//*[ends-with(name(), 'Amount')]", ns).flat().length, 0, "no name: never skipped");
  assert.equal(requiredNames("z:X", ns), null, "an unknown prefix is left to fontoxpath's own error");
  assert.equal(requiredNames("X", ns), null, "unprefixed");
  assert.equal(requiredNames("ancestor::a:X", ns), null, "an axis");
  assert.equal(requiredNames("a:X/text()", ns), null, "a kind test");
  assert.equal(requiredNames("(a:X | a:Y)/b:Z", ns), null, "a bracketed group");
});

test("every bracketed absolute context in the shipped rules selects what //(context) selects", { skip }, () => {
  const req = createRequire(import.meta.url);
  const fx = req("fontoxpath");
  const { parseXmlDocument } = req("slimdom");
  const groups = contexts.filter((c) => absoluteGroup(c.context));
  assert.ok(groups.length >= 28, `expected the Peppol, XRechnung and CTC-FR bracketed contexts, found ${groups.length}`);
  let nonEmpty = 0;
  for (const name of readdirSync(new URL("examples/", here)).filter((f) => /\.xml$/.test(f))) {
    const doc = parseXmlDocument(readFileSync(new URL(`examples/${name}`, here), "utf8").replace(/^\uFEFF/, ""));
    if (!/Invoice|CreditNote/.test(doc.documentElement?.localName ?? "")) continue;
    for (const { ns, context, file } of groups) {
      const o = { namespaceResolver: (p) => ns[p] ?? null };
      const slow = fx.evaluateXPathToNodes(`//(${context})`, doc, null, null, o);
      const fast = fx.evaluateXPathToNodes(context, doc, null, null, o);
      assert.equal(fast.length, slow.length, `${name}, ${file}: ${context.slice(0, 80)}`);
      assert.ok(fast.every((n, i) => n === slow[i]), `${name}, ${file}: same nodes in the same order`);
      if (fast.length) nonEmpty++;
    }
  }
  assert.ok(nonEmpty > 20, "the examples reach these contexts");
});

test("a context skipped for a missing element selects nothing under //(context)", { skip }, () => {
  const req = createRequire(import.meta.url);
  const fx = req("fontoxpath");
  const { parseXmlDocument } = req("slimdom");
  const sets = { "ubl-invoice.xml": ["en16931-ubl.json", "xrechnung-ubl.json"], "peppol-credit-note.xml": ["en16931-ubl.json", "peppol-ubl.json"], "cii-invoice.xml": ["en16931-cii.json", "xrechnung-cii.json"] };
  let skipped = 0;
  for (const [name, files] of Object.entries(sets)) {
    const doc = parseXmlDocument(readFileSync(new URL(`examples/${name}`, here), "utf8"));
    const names = new Set(fx.evaluateXPathToNodes("//*", doc, null, null, {}).map((e) => `${e.namespaceURI ?? ""} ${e.localName}`));
    for (const { ns, context, file } of contexts.filter((c) => files.includes(c.file))) {
      const need = requiredNames(context, ns);
      if (!need || !need.every((b) => b.some((n) => !names.has(n)))) continue;
      skipped++;
      const select = context.trim().startsWith("/") ? context : `//(${context})`;
      assert.deepEqual(fx.evaluateXPathToNodes(select, doc, null, null, { namespaceResolver: (p) => ns[p] ?? null }), [], `${name}, ${file}: ${context.slice(0, 80)}`);
    }
  }
  assert.ok(skipped > 100, `the shortcut covers most empty contexts (${skipped})`);
});

test("a context that does not compile still marks its rule skipped, shortcut or not", { skip }, () => {
  const req = createRequire(import.meta.url);
  const { parseXmlDocument } = req("slimdom");
  const runner = createPlainRunner({ fontoxpath: req("fontoxpath"), parseXml: parseXmlDocument });
  const check = { kind: "assert", id: "R-1", flag: "fatal", test: "true()", text: "[R-1]-x" };
  // a:Missing is absent from the document, but the predicate calls an unknown function: a static error.
  const rules = { ns: { a: "urn:a" }, prolog: "", patterns: [{ id: "p", rules: [{ context: "a:Missing[no-such-function()]", checks: [check] }] }] };
  const out = runner.runRules(rules, parseXmlDocument('<a:Root xmlns:a="urn:a"/>'));
  assert.deepEqual(out.skipped, ["R-1"]);
});
