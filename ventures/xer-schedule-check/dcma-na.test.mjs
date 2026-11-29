// DCMA points with nothing to measure are "n/a", not passes.
//
// The 2026-11-28 quality audit (portfolio/quality/audits/2026-11-28-xer-schedule-check.json,
// defect 0) found points 11 (missed tasks) and 14 (BEI) scoring PASS on files
// with nothing due by the data date, and point 13 (CPLI) forced to 1.0 and
// PASS on a file with no must-finish-by date, all three counted in "N of 14
// pass": on the public Expressway file 3 of its 8 passes were vacuous. DCMA
// measures missed tasks and BEI over work the baseline had due, and CPLI
// against the contract completion date; with neither there is no score.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseXer, xerText } from "./xer.mjs";
import { assess } from "./dcma.mjs";
import { gao } from "./gao.mjs";
import { reviewItems } from "./report.mjs";
import { EXAMPLE_XER } from "./example.mjs";

const point = (r, id) => r.checks.find((c) => c.id === id);

// the example with no must-finish-by date
const noTarget = () => {
  const x = parseXer(EXAMPLE_XER);
  x.tables.PROJECT[0].plan_end_date = "";
  return x;
};
// the example with no planned finish on any activity: nothing is due
const nothingDue = () => {
  const x = parseXer(EXAMPLE_XER);
  for (const t of x.tables.TASK) t.target_end_date = "";
  return x;
};

test("the example as shipped: every point measured, 6 of 14 pass", () => {
  const r = assess(parseXer(EXAMPLE_XER));
  assert.equal(r.measured, 14);
  assert.deepEqual(r.notMeasured, []);
  assert.equal(r.passed, 6);
  assert.ok(r.checks.every((c) => c.na === false));
});

test("no must-finish-by date: CPLI is n/a, not 1.0 and a pass", () => {
  const r = assess(noTarget());
  const c = point(r, 13);
  assert.equal(c.na, true);
  assert.equal(c.pass, null);
  assert.equal(c.value, null);
  assert.match(c.note, /no must-finish-by date/);
  assert.deepEqual(r.notMeasured, [13]);
  assert.equal(r.measured, 13);
  // the shipped example's CPLI (1.051) passed; it no longer counts
  assert.equal(r.passed, 5);
});

test("nothing due by the data date: missed tasks and BEI are n/a, out of the count", () => {
  const r = assess(nothingDue());
  for (const id of [11, 14]) {
    const c = point(r, id);
    assert.equal(c.na, true, `point ${id}`);
    assert.equal(c.pass, null, `point ${id}`);
    assert.equal(c.value, null, `point ${id}`);
    assert.equal(c.total, 0, `point ${id}`);
    assert.match(c.note, /nothing to measure/, `point ${id}`);
  }
  assert.deepEqual(r.notMeasured, [11, 14]);
  assert.equal(r.measured, 12);
  // 11 and 14 failed on the example (75%, 0.5), so the count holds at 6, now of 12
  assert.equal(r.passed, 6);
  assert.equal(r.passed, r.checks.filter((c) => c.pass === true).length);
});

test("a vacuous point is not raised as a review finding, nor fed to GAO as a test", () => {
  const x = nothingDue();
  const r = assess(x);
  const sources = reviewItems(r).map((i) => i.source);
  assert.ok(!sources.some((s) => /^DCMA (11|14)\./.test(s)), sources.join("; "));
  const g = gao(x, { report: r });
  const ids = g.practices.flatMap((p) => p.tests.map((t) => t.id));
  assert.ok(!ids.includes("dcma-11") && !ids.includes("dcma-14"), ids.join(", "));
  // a measured one still is
  const g2 = gao(parseXer(EXAMPLE_XER), { report: assess(parseXer(EXAMPLE_XER)) });
  assert.ok(g2.practices.flatMap((p) => p.tests.map((t) => t.id)).includes("dcma-14"));
});

test("the CLI prints N/A and the measured count", () => {
  const dir = mkdtempSync(join(tmpdir(), "xer-na-"));
  const f = join(dir, "no-target.xer");
  writeFileSync(f, xerText(noTarget()));
  const out = execFileSync(process.execPath, [new URL("./cli.mjs", import.meta.url).pathname, f], { encoding: "utf8" });
  assert.match(out, /DCMA 14-point: 5 of 13 pass \(1 not measurable on this file: point 13\)/);
  assert.match(out, /^N\/A\s+13\. Critical path length index/m);
});
