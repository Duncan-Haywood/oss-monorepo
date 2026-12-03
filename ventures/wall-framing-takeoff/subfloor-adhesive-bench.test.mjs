// Pins every figure how-many-tubes-of-subfloor-adhesive.html quotes to subfloor-adhesive-bench.mjs:
// a change to floor.mjs that moves a tube count fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cases, feetPerTube, glueFloor } from "./subfloor-adhesive-bench.mjs";

const html = readFileSync(new URL("./how-many-tubes-of-subfloor-adhesive.html", import.meta.url), "utf8");
const C = cases();
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const range = (xs) => [Math.min(...xs), Math.max(...xs)];

test("feet per tube is the tube's volume over the bead's section", () => {
  assert.equal(feetPerTube(28, 0.375).toFixed(1), "38.1");
  assert.equal(feetPerTube(10, 0.375).toFixed(1), "13.6");
  assert.equal(feetPerTube(28, 0.25).toFixed(1), "85.8");
  for (const [oz, b, label] of [[28, 0.375, "3/8 in"], [10, 0.375, "3/8 in"], [28, 0.25, "1/4 in"], [10, 0.25, "1/4 in"]])
    assert.ok(html.includes(`<tr><td>${oz} oz</td><td>${label}</td><td class="n">${feetPerTube(oz, b).toFixed(1)}</td><td class="n">${(feetPerTube(oz, b) / 1.1).toFixed(1)}</td></tr>`), `${oz} oz ${label}`);
});

test("every row of the table equals the benchmark", () => {
  assert.equal(C.length, 8);
  for (const c of C) {
    const row = `<tr><td>${c.wFt} x ${c.dFt} ft</td><td class="n">${c.area.toLocaleString("en-US")}</td><td class="n">${c.sheets}</td><td class="n">${fmt(c.feet16)}</td><td class="n">${c.t28}</td><td class="n">${c.t10}</td><td class="n">${fmt(c.feet24)}</td><td class="n">${c.t28at24}</td><td class="n">${c.t10at24}</td><td class="n">${c.t28quarter}</td><td class="n">${c.t28stair}</td></tr>`;
    assert.ok(html.includes(row), row);
    // the tubes bought lay the whole bead with 10% to spare
    assert.ok(c.t28 * feetPerTube(28, 0.375) >= c.feet16 * 1.1 - 1e-6);
  }
});

test("the ranges in the prose match the benchmark", () => {
  const [lo, hi] = range(C.map((c) => c.t28));
  assert.ok(html.includes(`${lo} to ${hi} tubes of 28 oz`));
  const [a, b] = range(C.map((c) => c.t28at24));
  assert.ok(html.includes(`${a} to ${b} tubes of 28 oz instead of ${lo} to ${hi}`));
  const [q0, q1] = range(C.map((c) => c.t28quarter));
  assert.ok(html.includes(`${q0} to ${q1} tubes`));
  const [t0, t1] = range(C.map((c) => c.t10));
  assert.ok(html.includes(`${t0} to ${t1} of them`));
  const sqft = range(C.map((c) => c.area / c.t28)).map((x) => x.toFixed(1));
  assert.ok(html.includes(`one per ${sqft[0]} to ${sqft[1]} sq ft of floor`));
  const sqft24 = range(C.map((c) => c.area / c.t28at24)).map((x) => x.toFixed(1));
  assert.ok(html.includes(`one per ${sqft24[0]} to ${sqft24[1]} sq ft`));
  const r24 = range(C.map((c) => c.t28at24 / c.t28)).map((x) => x.toFixed(2));
  assert.ok(html.includes(`${r24[0]} to ${r24[1]} times the tubes`));
  const r10 = range(C.map((c) => c.t10 / c.t28)).map((x) => x.toFixed(2));
  assert.ok(html.includes(`${r10[0]} to ${r10[1]} times`));
  for (const c of C) assert.equal((c.sheets / c.t28).toFixed(1), "1.3");
  // a stairwell takes the same tubes or one fewer
  for (const c of C) assert.ok(c.t28stair === c.t28 || c.t28stair === c.t28 - 1, `${c.wFt}x${c.dFt}`);
  assert.ok(C.some((c) => c.t28stair === c.t28 - 1));
});

test("a stairwell never adds glue (the 2026-12-03 fix)", () => {
  for (const c of C) assert.ok(glueFloor(c.wFt, c.dFt, { stair: true }).feet < c.feet16);
});
