// Pins every figure how-many-nails-to-frame-a-house.html quotes to how-many-nails-bench.mjs: a change to
// fasteners.mjs, roof.mjs or the sheathing that moves a count fails here, and so does a page that drifts
// from the bench. The paid copy (ventures/residential-takeoff/apps/wall-framing-takeoff/) runs the same
// test against its own engine, which also counts the rake overhang's nails.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { samplePlan, takeoff } from "./engine.mjs";
import { CASES, WALL_FRAMING, count, fmt, pageRows, table } from "./how-many-nails-bench.mjs";

const html = readFileSync(new URL("./how-many-nails-to-frame-a-house.html", import.meta.url), "utf8");

test("the parts add up to the total, and the order is the total plus 10% rounded up", () => {
  for (const x of table()) {
    assert.equal(x.wallFraming + x.wallSheathing + x.roofFraming + x.roofSheathing, x.total, x.key);
    assert.equal(x.order, Math.ceil(x.total * 1.1 - 1e-9), x.key);
    assert.equal(x.roofSheathing, x.roofSheets * x.roofNailsPerSheet, x.key);
    const listed = Object.entries(x.by).filter(([k]) => WALL_FRAMING.has(k)).reduce((t, [, v]) => t + v, 0);
    assert.equal(listed, x.wallFraming, x.key);
  }
});

test("stud end nails are four per stud, king, jack and cripple, by hand from the takeoff's members", () => {
  const plan = samplePlan();
  const r = /** @type {any} */ (takeoff(plan));
  let pieces = 0;
  for (const w of r.walls) for (const m of w.members) if (["stud", "king", "jack", "cripple"].includes(m.kind)) pieces++;
  assert.equal(count(CASES[0]).by["Stud, king and cripple ends"], 4 * pieces);
});

test("the cases move the count the way the page says", () => {
  const k = Object.fromEntries(table().map((x) => [x.key, x]));
  assert.ok(k.edge3.total > k.edge4.total && k.edge4.total > k.drawn.total);
  assert.ok(k.adv24.total < k.at24.total && k.at24.total < k.drawn.total);
  assert.ok(k.trusses.total < k.drawn.total && k.trusses.roofFraming < k.drawn.roofFraming);
  // the sheathing schedule leaves the framing alone; trusses leave the walls alone
  assert.equal(k.edge4.wallFraming, k.drawn.wallFraming);
  assert.equal(k.edge4.roofFraming, k.drawn.roofFraming);
  assert.equal(k.trusses.wallFraming, k.drawn.wallFraming);
  assert.equal(k.trusses.wallSheathing, k.drawn.wallSheathing);
  // sheathing is most of the nails in every case
  for (const x of table()) assert.ok(x.sheathingShare > 0.6, x.key);
});

test("the page carries the bench's table rows and headline counts", () => {
  for (const row of pageRows()) assert.ok(html.includes(row), row);
  const d = count(CASES[0]);
  for (const n of [d.total, d.order, d.wallFraming, d.wallSheathing, d.roofFraming, d.roofSheathing]) assert.ok(html.includes(fmt(n)), fmt(n));
  for (const [name, n] of Object.entries(d.by)) if (name !== "Sheathing nails") assert.ok(html.includes(`<tr><td>${name}</td><td class="n">${fmt(n)}</td></tr>`), name);
  assert.ok(html.includes(`${Math.round(100 * d.sheathingShare)}%`));
});

test("the page carries the disclaimer and is in the nav, sitemap and llms.txt", () => {
  assert.match(html, /No warranty\./);
  assert.match(html, /not checked against any code, nailing schedule/);
  for (const f of ["more-tools.mjs", "sitemap.xml", "llms.txt", "nail-calculator.html"]) {
    assert.ok(readFileSync(new URL(`./${f}`, import.meta.url), "utf8").includes("how-many-nails-to-frame-a-house.html"), f);
  }
});
