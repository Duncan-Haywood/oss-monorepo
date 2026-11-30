import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chimneys, dormers, sidewalls, summary } from "./step-flashing-bench.mjs";
import { layoutDormer } from "./dormer.mjs";

const html = readFileSync(new URL("./how-much-step-flashing.html", import.meta.url), "utf8");
const cells = (/** @type {string} */ attr, /** @type {string} */ key) => {
  const m = html.match(new RegExp(`<tr data-${attr}="${key}">(.*?)</tr>`));
  assert.ok(m, `${attr} ${key} row on the page`);
  return [...m[1].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => c[1]);
};

test("every table row on the page is the bench's", () => {
  for (const r of sidewalls()) assert.deepEqual(cells("side", `${r.ft}-${r.pitch}`).slice(3), [r.byPlan, r.bySlope, r.byFive, r.laid].map(String));
  for (const r of dormers()) assert.deepEqual(cells("dormer", `${r.H}-${r.mainPitch}`).slice(4), [...[r.byPlan, r.bySlope, r.byFive].map(String), `${r.min} to ${r.laid}`]);
  for (const r of chimneys()) assert.deepEqual(cells("chimney", `${r.depth}-${r.pitch}`).slice(3), [...[r.byPlan, r.bySlope, r.byFive].map(String), `${r.min} to ${r.laid}`]);
  assert.equal((html.match(/<tr data-(?:side|dormer|chimney)=/g) || []).length, 47);
});

test("the page's claims hold", () => {
  const s = summary();
  // the plan length runs short on all 47, by 1 to 14
  for (const g of Object.values(s)) assert.equal(g.byPlan.short, g.byPlan.n);
  assert.equal(Math.min(...Object.values(s).map((g) => g.byPlan.min)), -14);
  assert.equal(Math.max(...Object.values(s).map((g) => g.byPlan.max)), -1);
  // the slope length, totalled once, runs 1 to 3 short on every one; one on every sidewall (the starter piece)
  for (const g of Object.values(s)) assert.equal(g.bySlope.short, g.bySlope.n);
  assert.deepEqual([s.sidewall.bySlope.min, s.sidewall.bySlope.max], [-1, -1]);
  assert.equal(Math.min(s.dormer.bySlope.min, s.chimney.bySlope.min), -3);
  // a 5 in exposure: never short on sidewalls or dormers, short on 9 of 15 chimneys by up to 2
  assert.equal(s.sidewall.byFive.short + s.dormer.byFive.short, 0);
  assert.deepEqual([s.chimney.byFive.short, s.chimney.byFive.min], [9, -2]);
  assert.match(html, /short on 9 of 15 by up to 2 pieces/);
  const sum = (/** @type {any[]} */ rows, /** @type {string} */ k) => rows.reduce((t, r) => t + r[k], 0);
  assert.match(html, new RegExp(`${sum(sidewalls(), "laid")} laid; the plan length ordered ${sum(sidewalls(), "byPlan")}, the slope length ${sum(sidewalls(), "bySlope")}`));
  assert.match(html, new RegExp(`${sum(dormers(), "min")} to ${sum(dormers(), "laid")} laid; the plan length ordered ${sum(dormers(), "byPlan")}`));
  assert.match(html, new RegExp(`${sum(chimneys(), "min")} to ${sum(chimneys(), "laid")} laid; the plan length ordered ${sum(chimneys(), "byPlan")}`));
});

test("the bench's dormer cheeks are the dormer calculator's", () => {
  for (const r of dormers()) {
    const d = /** @type {any} */ (layoutDormer({ width: 72, eaveHeight: r.H, pitch: 8, mainPitch: r.mainPitch }));
    assert.equal(d.flashing.stepPieces, r.laid, `${r.H} in on ${r.mainPitch}:12`);
  }
});

test("the FAQ's worked figures", () => {
  const side = sidewalls().find((r) => r.ft === 8 && r.pitch === 6);
  assert.equal(side?.laid, 21);
  assert.equal(side?.slopeFt.toFixed(2), "8.94");
  const ch = chimneys().find((r) => r.depth === 32 && r.pitch === 8);
  assert.deepEqual([ch?.min, ch?.laid, ch?.bySlope], [14, 16, 14]);
  const dm = dormers().find((r) => r.H === 60 && r.mainPitch === 8);
  assert.deepEqual([dm?.plan, Math.round(dm?.slopeIn ?? 0), dm?.min, dm?.laid], [90, 108, 40, 42]);
});
