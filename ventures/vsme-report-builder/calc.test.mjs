import { test } from "node:test";
import assert from "node:assert/strict";
import { analyse, reportMarkdown, parseNum, EXAMPLE, FIELDS, DISCLOSURES } from "./calc.mjs";

test("parseNum reads European and English number styles", () => {
  assert.equal(parseNum("1,234.5"), 1234.5);
  assert.equal(parseNum("1.234,5"), 1234.5);
  assert.equal(parseNum("1 234,5"), 1234.5);
  assert.equal(parseNum("0,5"), 0.5);
  assert.equal(parseNum("12,5"), 12.5);
  assert.equal(parseNum(""), null);
  assert.equal(parseNum("abc"), null);
});

test("the example is complete and derives the expected totals", () => {
  const a = analyse(EXAMPLE);
  assert.equal(a.counts.complete, 11);
  assert.equal(a.derived.energyMWh, 490);
  assert.equal(a.derived.renewableMWh, 45);
  assert.equal(a.derived.renewableSharePct, 9.2);
  assert.equal(a.derived.ghgT, 132);
  assert.equal(a.derived.accidentRatePer200kH, 7.41);
  assert.equal(a.derived.ghgIntensityPerMEur, 31.43);
  assert.equal(a.derived.payGapPct, 9.8);
  assert.equal(a.derived.trainingHoursPerMan, 5);
  assert.equal(a.derived.trainingHoursPerWoman, 7.5);
  assert.equal(a.derived.recycledPct, 71.1);
  assert.deepEqual(a.flags.filter((f) => f.level === "error"), []);
});

test("an empty form is all missing and prints 'not reported', never zero", () => {
  const a = analyse({});
  assert.equal(a.counts.missing, 11);
  const md = reportMarkdown({});
  assert.match(md, /Scope 1: not reported/);
  assert.doesNotMatch(md, /Scope 1: 0/);
});

test("a typed zero is a reported zero", () => {
  const md = reportMarkdown({ ...EXAMPLE, fatalities: "0", fines: "0" });
  assert.match(md, /fatalities: 0/);
  assert.match(md, /fines: 0 EUR/);
});

test("consistency checks fire", () => {
  const f = (patch) => analyse({ ...EXAMPLE, ...patch }).flags.map((x) => x.text).join("|");
  assert.match(f({ empTemporary: 5 }), /Permanent plus temporary is 36/);
  assert.match(f({ empFemale: 2 }), /Men, women and other add to 28/);
  assert.match(f({ elecRenMWh: 999 }), /Renewable electricity is larger/);
  assert.match(f({ hazWasteT: 50 }), /Hazardous waste is larger/);
  assert.match(f({ hoursWorked: "" }), /Hours worked are missing/);
  assert.match(f({ factorSource: "" }), /source of the emission factors/);
  assert.match(f({ scope2t: 0 }), /Scope 2 of zero/);
  assert.match(f({ bargainPct: 140 }), /between 0 and 100/);
  assert.match(f({ payFemale: "" }), /both average pay figures/);
  assert.match(f({ waterM3: -5 }), /negative/);
  assert.match(f({ basis: "headcount", empTotal: 34.5 }), /whole number/);
});

test("errors sort before warnings", () => {
  const a = analyse({ ...EXAMPLE, scope2t: 0, empTemporary: 5 });
  assert.equal(a.flags[0].level, "error");
});

test("every field belongs to a known disclosure and ids are unique", () => {
  const ids = new Set();
  for (const f of FIELDS) { assert.ok(DISCLOSURES[f.d], f.id); assert.ok(!ids.has(f.id)); ids.add(f.id); }
  assert.equal(Object.keys(DISCLOSURES).length, 11);
});

test("the year prints without a thousands separator", () => {
  const md = reportMarkdown(EXAMPLE);
  assert.match(md, /Example Metalworks GmbH, 2025/);
  assert.match(md, /Reporting year: 2025/);
});

// EFRAG VSME post-consultation text (SR TEG paper 05-02, 26 Sep 2024), para 205: 3 accidents in 80,000 hours -> 7.5.
// The tool printed 37.5 (per million hours) until quality round 125 (portfolio/quality/audits/2026-11-30-vsme-report-builder.json).
test("accident rate follows EFRAG's worked example (per 200,000 hours)", () => {
  assert.equal(analyse({ accidents: 3, hoursWorked: 80000 }).derived.accidentRatePer200kH, 7.5);
  assert.match(reportMarkdown({ accidents: 3, hoursWorked: 80000 }), /rate of recordable accidents: 7\.5 \(per 200,000 hours/);
});

test("GHG intensity is total GHG over turnover, and its absence is flagged", () => {
  assert.equal(analyse({ scope1t: 10, scope2t: 5, turnover: 3000000 }).derived.ghgIntensityPerMEur, 5);
  assert.equal(analyse({ scope1t: 10 }).derived.ghgIntensityPerMEur, null);
  assert.ok(analyse({ scope1t: 10 }).flags.some((f) => /GHG intensity/.test(f.text)));
});

test("more than 3,000 hours per employee is flagged, 3,000 is not", () => {
  assert.ok(analyse({ hoursWorked: 30001, empTotal: 10 }).flags.some((f) => /3,000 hours/.test(f.text)));
  assert.ok(!analyse({ hoursWorked: 30000, empTotal: 10 }).flags.some((f) => /3,000 hours/.test(f.text)));
});
