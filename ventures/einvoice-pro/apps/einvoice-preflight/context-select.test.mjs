// A rule context from the root is evaluated once, not once per node (contextSelect in
// plain-schematron.mjs; docs/history/einvoice-preflight-tests-perf-2026-12-05.md).
// These pin the shortcut to the plain `//(context)` it replaces: same nodes, same order.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { absoluteContext, contextSelect, xmlWhitespaceRewrite } from "./plain-schematron.mjs";
import { plainAvailable } from "./plain-node.mjs";

test("absoluteContext: only contexts that select the same nodes from anywhere", () => {
  for (const c of [
    "/ubl:Invoice",
    "(/a:Invoice/b:X | /c:CreditNote/b:X)",
    "(/a:Invoice/b:X | /c:CreditNote/b:X)[(root(.)/x = 'DE') and count(y) > 1]",
    "(/a | /b)[1]/c",
    "((/a | /b))",
    "(/a)[x = '|'] | /b",
    "(/a[p = ')'] | /b)",
  ]) assert.ok(absoluteContext(c), c);
  for (const c of [
    "cbc:Amount",
    "cac:InvoiceLine | cac:CreditNoteLine",
    "(/a | b)",
    "(/a | /b) | c",
    "(/a)[1] | c:d",
    "(/a | /b) except c",
    "(/a) || 'x'",
    "(/a)c",
    "(a)/b",
    "(/a",
    "",
  ]) assert.ok(!absoluteContext(c), c);
  assert.equal(contextSelect("cbc:Amount"), "//(cbc:Amount)");
  assert.equal(contextSelect("/ubl:Invoice"), "/ubl:Invoice");
  assert.equal(contextSelect("(/a | /b)[x]"), "(/a | /b)[x]");
});

const plain = new URL("./plain/", import.meta.url);
const ready = plainAvailable() && existsSync(new URL("xrechnung-ubl.json", plain));

test("every shortened context in the shipped rule sets selects what //(context) selects", { skip: !ready && "npm i --no-save slimdom fontoxpath" }, () => {
  const require = createRequire(import.meta.url);
  const fx = require("fontoxpath");
  const { parseXmlDocument } = require("slimdom");
  const docs = ["ubl-invoice.xml", "ubl-invoice-with-defects.xml", "ubl-credit-note-with-defects.xml", "xrechnung-cii-invoice.xml"]
    .map((f) => parseXmlDocument(readFileSync(new URL(`./examples/${f}`, import.meta.url), "utf8").replace(/^﻿/, "")));
  let shortened = 0;
  let nonEmpty = 0;
  for (const file of readdirSync(plain).filter((f) => f.endsWith(".json"))) {
    const rules = JSON.parse(readFileSync(new URL(file, plain), "utf8"));
    if (!rules.patterns) continue;
    const opts = { namespaceResolver: (p) => rules.ns[p] ?? null };
    for (const pattern of rules.patterns) for (const rule of pattern.rules) {
      // the runner applies the whitespace rewrite first; the raw context is checked too
      for (const context of new Set([rule.context, xmlWhitespaceRewrite(rule.context)])) {
        const old = context.startsWith("/") ? context : `//(${context})`;
        const now = contextSelect(context);
        if (now === old) continue;
        shortened++;
        if (context !== rule.context) continue; // the rewrite's function is registered only by a runner
        for (const doc of docs) {
          const a = fx.evaluateXPathToNodes(old, doc, null, null, opts);
          const b = fx.evaluateXPathToNodes(now, doc, null, null, opts);
          if (a.length) nonEmpty++;
          assert.equal(b.length, a.length, `${file}: ${context.slice(0, 80)}`);
          assert.ok(a.every((n, i) => n === b[i]), `${file}: ${context.slice(0, 80)}: order`);
        }
      }
    }
  }
  assert.ok(shortened >= 28, `the XRechnung contexts are shortened (${shortened})`);
  assert.ok(nonEmpty > 0, "some shortened context selects nodes in the examples");
});
