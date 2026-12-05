import { test } from "node:test";
import assert from "node:assert/strict";
import { compute, parseSteps, sovCsv, summaryText, sampleLog, SAMPLE_SETTINGS } from "./mobilization.mjs";

const HEAD = "Pay app,Work to date,Mobilization billed,Final";
const log = (...rows) => [HEAD, ...rows].join("\n");

test("sample: every pay app matches a hand calculation", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  assert.deepEqual(r.errors, []);
  // Basis 480,000 - 24,000 = 456,000. Cap 4% x 480,000 = 19,200.
  assert.equal(r.totals.basisAmount, 45600000);
  assert.equal(r.totals.capAmount, 1920000);
  // 30,000 / 456,000 = 6.58% -> 25% step -> 6,000; 60,000 -> 13.16% -> 50% -> 12,000;
  // 140,000 -> 30.70% -> 75% -> 18,000; 250,000 -> 54.82% -> 100% -> 24,000, held to the 19,200 cap.
  assert.deepEqual(r.rows.map((x) => x.allowed), [600000, 1200000, 1800000, 1920000]);
  assert.deepEqual(r.rows.map((x) => x.thisPeriod), [600000, 600000, 600000, 120000]);
  assert.deepEqual(r.rows.map((x) => x.over), [0, 600000, 0, 0]);
  assert.equal(r.rows[3].capped, true);
  assert.equal(r.totals.leftOnLine, 480000);
  // The work needed for each step: 5%, 10%, 25%, 50% of 456,000.
  assert.deepEqual(r.milestones.map((m) => [m.workNeeded, m.allowed]), [[2280000, 600000], [4560000, 1200000], [11400000, 1800000], [22800000, 1920000]]);
  const titles = r.findings.map((f) => `${f.severity}:${f.title}`).join("\n");
  assert.match(titles, /high:Pay app 2: \$18,000\.00 of mobilization billed to date, but 13\.16% earned allows \$12,000\.00\. The \$6,000\.00 difference is over-billed/);
  assert.match(titles, /info:The cap of 4% of the original contract \(\$19,200\.00\) holds \$4,800\.00/);
  assert.equal(r.findings[0].severity, "high");
});

test("the page's worked example table states the calculator's figures", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("./mobilization-billing.html", import.meta.url), "utf8");
  for (const s of ["$456,000", "$19,200.00", "$22,800", "$45,600", "$114,000", "$228,000", "$6,000.00 over-billed", "$4,800"]) assert.ok(html.includes(s), s);
});

test("final pay app releases the whole line past the cap; this period is the release", () => {
  const r = compute(log("1,250000,,", "2,456000,,yes"), SAMPLE_SETTINGS);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.rows.map((x) => [x.allowed, x.thisPeriod, x.billed]), [[1920000, 1920000, null], [2400000, 480000, null]]);
  assert.equal(r.totals.leftOnLine, 0);
  assert.ok(!r.findings.some((f) => /holds/.test(f.title)));
});

test("no steps: mobilization is payable in full from the first pay app, still held to the cap", () => {
  const none = compute(log("1,1000,,"), { contract: "100000", mobilization: "5000" });
  assert.equal(none.rows[0].allowed, 500000);
  const capped = compute(log("1,1000,,"), { contract: "100000", mobilization: "5000", cap: "3" });
  assert.equal(capped.rows[0].allowed, 300000);
  assert.match(summaryText(capped), /cap before final \$3,000\.00/);
});

test("basis: original contract sum vs the sum less mobilization changes when a step is reached", () => {
  const s = { contract: "100000", mobilization: "10000", steps: "10, 50" };
  // 9,500 is 10.56% of 90,000 but 9.5% of 100,000.
  assert.equal(compute(log("1,9500,,"), s).rows[0].allowed, 500000);
  assert.equal(compute(log("1,9500,,"), { ...s, basis: "contract" }).rows[0].allowed, 0);
  // Exactly on the threshold counts as reached.
  assert.equal(compute(log("1,10000,,"), { ...s, basis: "contract" }).rows[0].allowed, 500000);
});

test("next step names the work to date that unlocks it", () => {
  const r = compute(log("1,30000,6000,"), SAMPLE_SETTINGS);
  const next = r.findings.find((f) => f.title.startsWith("Next step"));
  assert.match(next.title, /10% earned, which is \$45,600\.00 of base work to date \(\$15,600\.00 more than pay app 1\), lets you bill \$12,000\.00/);
});

test("under-billing is noted; falling work to date and rows after final are flagged", () => {
  const r = compute(log("1,60000,6000,", "2,50000,,", "3,456000,,yes", "4,456000,,"), SAMPLE_SETTINGS);
  const titles = r.findings.map((f) => `${f.severity}:${f.title}`).join("\n");
  assert.match(titles, /info:Pay app 1: \$6,000\.00 more mobilization could have been billed/);
  assert.match(titles, /high:Pay app 2: work to date \(\$50,000\.00\) is lower/);
  assert.match(titles, /high:Pay app 4 comes after the one marked final/);
});

test("steps parse in several shapes and bad ones are reported, not guessed", () => {
  assert.deepEqual(parseSteps("5%: 25%\n10 -> 50\n25\t75\n# comment\n50 = 100").steps.map((x) => [x.at, x.pct]), [[0.05, 0.25], [0.1, 0.5], [0.25, 0.75], [0.5, 1]]);
  assert.match(parseSteps("10, 50\n5, 75").errors.join(), /must be higher/);
  assert.match(parseSteps("5, 50\n10, 25").errors.join(), /cannot be lower/);
  assert.match(parseSteps("5, 150").errors.join(), /Step 1/);
  assert.match(parseSteps("five, 25").errors.join(), /Step 1/);
});

test("bad settings and rows are reported, not guessed", () => {
  assert.match(compute(sampleLog(), { ...SAMPLE_SETTINGS, contract: "" }).errors.join(), /original contract sum/);
  assert.match(compute(sampleLog(), { ...SAMPLE_SETTINGS, mobilization: "500000" }).errors.join(), /less than the original contract/);
  assert.match(compute(sampleLog(), { ...SAMPLE_SETTINGS, cap: "abc" }).errors.join(), /cap must be/);
  assert.match(compute("Pay app,Amount\n1,5", SAMPLE_SETTINGS).errors.join(), /No work to date column/);
  assert.match(compute(log("1,lots,,"), SAMPLE_SETTINGS).errors.join(), /work to date is not a dollar figure/);
  assert.match(compute(log("1,1000,,maybe"), SAMPLE_SETTINGS).errors.join(), /not yes or no/);
});

test("SOV rows carry previous, this period and balance, and guard against formula injection", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  const lines = sovCsv(r).split("\n");
  assert.equal(lines.length, 5);
  assert.equal(lines[2], "2,Mobilization,24000.00,6000.00,6000.00,12000.00,50.00,12000.00");
  assert.equal(lines[4], "4,Mobilization,24000.00,18000.00,1200.00,19200.00,80.00,4800.00");
  const evil = compute(log("=HYPERLINK(1),1000,,"), SAMPLE_SETTINGS);
  assert.match(sovCsv(evil), /^"'=HYPERLINK/m);
});
