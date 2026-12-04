// absoluteContext() lets runRules evaluate a bracketed absolute context once instead of
// as `//(context)` (docs/history/einvoice-preflight-rules-tests-perf-2026-12-04.md).
// These tests pin that both forms select the same nodes, in the same order, for every
// shipped context the shortcut takes, on a shipped UBL invoice and credit note (the
// shortcut's contexts are all UBL: XRechnung, Peppol, CTC-FR).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import { absoluteContext } from "./plain-schematron.mjs";

test("absoluteContext takes absolute paths and bracketed unions of them, nothing else", () => {
  for (const c of ["/a", "/a|/b", "(/a | /b)", "(/a | /b)[x = 1]", "(/a)/b[c]", "((/a | /b))//c", "(/a[f(., 'x|y')])"]) assert.equal(absoluteContext(c), true, c);
  for (const c of ["a", "a | /b", "(/a | b)", "(/a) except /b", "(/a)[1] + 1", "(/a || 'x')", "(/a), /b", "(a)/b", "(/a", "f(/a)"]) assert.equal(absoluteContext(c), false, c);
});

let fx;
let parse;
try {
  const require = createRequire(import.meta.url);
  fx = require("fontoxpath");
  parse = require("slimdom").parseXmlDocument;
} catch {}

test("every shipped context the shortcut takes selects what //(context) selects", { skip: fx ? false : "npm i --no-save slimdom fontoxpath" }, () => {
  // An XRechnung invoice and a Peppol credit note: both roots, both customisations. The
  // `//(...)` side is the slow form this shortcut avoids, so two samples, not all of them.
  const docs = ["ubl-invoice.xml", "peppol-credit-note.xml"]
    .map((f) => ({ f, doc: parse(fs.readFileSync(new URL(`./examples/${f}`, import.meta.url), "utf8")) }));
  let taken = 0;
  let compared = 0;
  for (const file of fs.readdirSync(new URL("./plain/", import.meta.url)).filter((f) => f.endsWith(".json") && f !== "manifest.json")) {
    const rules = JSON.parse(fs.readFileSync(new URL(`./plain/${file}`, import.meta.url), "utf8"));
    if (!rules.patterns) continue;
    const opts = { namespaceResolver: (p) => rules.ns[p] ?? null };
    for (const rule of rules.patterns.flatMap((p) => p.rules)) {
      const c = rule.context;
      if (c.startsWith("/") || !absoluteContext(c)) continue;
      taken++;
      assert.ok(file.includes("-ubl"), `${file}: a non-UBL context takes the shortcut; add a sample of its syntax here`);
      for (const { f, doc } of docs) {
        let a;
        let b;
        try { a = fx.evaluateXPathToNodes(`//(${c})`, doc, null, null, opts); } catch { a = "throws"; }
        try { b = fx.evaluateXPathToNodes(c, doc, null, null, opts); } catch { b = "throws"; }
        assert.ok(a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((n, i) => n === b[i])), `${file} on ${f}: ${c.slice(0, 80)}`);
        compared++;
      }
    }
  }
  assert.ok(taken >= 28, `the shortcut takes ${taken} shipped contexts; 28 on 2026-12-04`);
  assert.ok(compared > 0);
});
