// A rule context whose union branches all start at the root runs once instead of as
// //(context) (plain-schematron.mjs, rootedContext; perf pass 2026-12-05). These tests pin
// which contexts count, and that for every such context in the shipped rule sets both
// spellings select the same nodes, in the same order, on the example invoices.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { rootedContext } from "./plain-schematron.mjs";
import { plainAvailable } from "./plain-node.mjs";

test("only contexts that start at the root on every branch, with nothing after them, count as rooted", () => {
  for (const c of ["/a", "/a | /b", "(/a | /b)/c", "(/a)[1]", "((/a | /b)/c | /d)[x]", "/a[x = '(']", "(/a[b = 'x | y'])/c"]) assert.equal(rootedContext(c), true, c);
  for (const c of ["a", "cac:X", "(cac:X)", "(/a | b)/c", "(/a)/b | c", "(/a) = 1", "(/a | /b) and true()", "(/a)!b", "/a | b", "(ubl:Invoice/cac:InvoiceLine|cn:CreditNote/cac:CreditNoteLine)/cac:BillingReference", "", "(/a"]) assert.equal(rootedContext(c), false, c);
});

const skip = plainAvailable() ? false : "npm i --no-save slimdom fontoxpath";
test("each rooted context in the shipped rule sets selects what //(context) selects", { skip }, () => {
  const require = createRequire(import.meta.url);
  const { evaluateXPathToNodes } = require("fontoxpath");
  const { parseXmlDocument } = require("slimdom");
  const dir = new URL("./plain/", import.meta.url);
  const docs = readdirSync(new URL("./examples/", import.meta.url)).filter((f) => /^(ubl|peppol)-.*\.xml$/.test(f))
    .map((f) => parseXmlDocument(readFileSync(new URL(`./examples/${f}`, import.meta.url), "utf8")));
  assert.ok(docs.length >= 3);
  let rooted = 0;
  let selected = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "manifest.json")) {
    const rules = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    if (!rules.patterns) continue;
    const xpath = { namespaceResolver: (p) => rules.ns?.[p] ?? null };
    for (const p of rules.patterns) for (const r of p.rules) {
      if (r.context.startsWith("/") || !rootedContext(r.context)) continue;
      rooted++;
      for (const doc of docs) {
        let a, b;
        try { a = evaluateXPathToNodes(`//(${r.context})`, doc, null, null, xpath); } catch { a = "error"; }
        try { b = evaluateXPathToNodes(r.context, doc, null, null, xpath); } catch { b = "error"; }
        assert.ok(a === b || (a.length === b.length && a.every((n, i) => n === b[i])), `${file}: ${r.context.slice(0, 120)}`);
        if (Array.isArray(b)) selected += b.length;
      }
    }
  }
  // Peppol BIS (11, current and next) and XRechnung UBL (4) are the sets that write them.
  assert.ok(rooted >= 26, `only ${rooted} rooted contexts`);
  assert.ok(selected > 0, "no rooted context selected anything on the examples");
});
