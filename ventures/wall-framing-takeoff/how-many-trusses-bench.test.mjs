// Pins every figure how-many-trusses.html quotes to how-many-trusses-bench.mjs: a change to roof.mjs or
// fasteners.mjs that moves a truss count, a tie count or a nail count fails here, and so does a page that
// drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { benchPlan, sweep, SPACINGS, ruleTrusses, engineTrusses, compares, pageRows } from "./how-many-trusses-bench.mjs";

const html = readFileSync(new URL("./how-many-trusses.html", import.meta.url), "utf8");
const plan = benchPlan();
const n = (/** @type {number} */ x) => x.toLocaleString("en-US");

test("the rule is length / spacing rounded up plus one, and the layout drops a mark within 5-1/4 in of the end truss", () => {
  assert.equal(ruleTrusses(480, 24), 21);
  assert.equal(engineTrusses(480, 24, plan), 21);
  // 40 ft 4 in: the 21st mark (480 in) is 3-1/4 in from the far end truss's centre (483-1/4 in), so it is left out
  assert.equal(ruleTrusses(484, 24), 22);
  assert.equal(engineTrusses(484, 24, plan), 21);
  // 40 ft 6 in: 5-1/4 in away, the mark is kept
  assert.equal(engineTrusses(486, 24, plan), 22);
  assert.equal(ruleTrusses(432, 24), 19);
  assert.ok(html.includes("A 40 ft 4 in house at 24 in: the rule says 22, the layout sets 21, because the 21st mark would stand 3-1/4 in from the end truss."));
});

test("the sweep table equals the benchmark, and the rule is never under or more than one truss over", () => {
  for (const row of pageRows(plan).sweepRows) assert.ok(html.includes(row), row);
  for (const s of SPACINGS) {
    const r = sweep(s, plan);
    assert.equal(r.under, 0);
    assert.equal(r.maxOver, 1);
  }
  const s24 = sweep(24, plan);
  assert.ok(html.includes(`at 24 in it matched on ${s24.match} of 481 lengths and was one truss over on the other ${s24.over}`));
  assert.ok(html.includes(`one over on ${s24.over} of 481 lengths and never under`)); // FAQ
});

test("the house table and its summary equal the benchmark", () => {
  for (const row of pageRows(plan).houseRows) assert.ok(html.includes(row), row);
  const c = compares(plan);
  const sum = (/** @type {(x: any) => number} */ f) => c.reduce((t, x) => t + f(x), 0);
  for (const x of c) {
    assert.equal(x.rule, x.trusses);
    assert.equal(x.trussTies, 2 * x.trusses);
    assert.equal(x.rafterTies, x.rafters);
    assert.equal(x.sheets, x.rafterSheets);
    assert.equal(x.trussPerSheet, 56);
    assert.equal(x.rafterPerSheet, 64);
  }
  const trusses = sum((x) => x.trusses), pieces = sum((x) => x.rafters + x.barges);
  assert.ok(html.includes(`${trusses} trusses stood where ${pieces} rafters and barge rafters would</strong>, about a third as many`));
  assert.ok(Math.abs(trusses / pieces - 1 / 3) < 0.05);
  const tt = sum((x) => x.trussTies), rt = sum((x) => x.rafterTies);
  assert.ok(html.includes(`<strong>${tt} uplift ties against ${rt}</strong>`));
  assert.equal(html.split(`${tt} ties for the four truss roofs against ${rt}`).length - 1, 2); // FAQ and its schema
  assert.ok(html.includes(`${n(sum((x) => x.trussNails))} against ${n(sum((x) => x.rafterNails))} across the four roofs`));
  assert.ok(html.includes(`also take ${sum((x) => x.ridges)} ridge boards and ${sum((x) => x.blocks)} ladder blocks`));
  const lo = c[0], hi = c[c.length - 1];
  assert.equal(html.split(`${lo.trusses} to ${hi.trusses} trusses at 24 in stood where ${lo.rafters + lo.barges} to ${hi.rafters + hi.barges} rafters`).length - 1, 2);
});

test("the page carries the FAQ schema for its visible questions, the disclaimer and the links", () => {
  const ld = JSON.parse(/** @type {RegExpMatchArray} */ (html.match(/<script type="application\/ld\+json">(.*?)<\/script>/))[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
  assert.ok(html.includes("No warranty."));
  assert.ok(html.includes('href="roof-calculator.html"'));
  assert.ok(html.includes('href="../residential-takeoff/"'));
});
