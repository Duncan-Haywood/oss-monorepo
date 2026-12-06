import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateCenter, teachersNeeded, summaryText } from "./calc.mjs";

const base = {
  hourlyWage: 16, burdenPct: 12, hoursOpenPerDay: 8, teacherShiftHours: 8, absencePct: 0, collectionPct: 100,
  fixedMonthly: 6000, directorMonthly: 0, variablePerChildMonth: 0,
  groups: [{ name: "Toddlers", ratio: 6, capacity: 12, enrolled: 6, weeklyTuition: 300 }],
};

test("teachersNeeded is a step function of enrollment", () => {
  assert.equal(teachersNeeded(0, 6), 0);
  assert.equal(teachersNeeded(1, 6), 1);
  assert.equal(teachersNeeded(6, 6), 1);
  assert.equal(teachersNeeded(7, 6), 2);
});

test("monthly P&L for one full room", () => {
  const r = calculateCenter(base);
  const rev = 6 * 300 * (52 / 12);
  const teacher = 16 * 8 * 5 * (52 / 12) * 1.12;
  assert.ok(Math.abs(r.revenue - rev) < 0.01);
  assert.ok(Math.abs(r.staff - teacher) < 0.01);
  assert.ok(Math.abs(r.profit - (rev - teacher - 6000)) < 0.01);
});

test("child #7 adds a teacher and a ratio-cliff finding appears", () => {
  const r = calculateCenter(base);
  const f = r.findings.find((x) => /child #7 costs you a teacher/.test(x.title));
  assert.ok(f, JSON.stringify(r.findings));
  assert.equal(f.severity, "medium");
});

test("free seats before the next hire are reported when a room has slack", () => {
  const r = calculateCenter({ ...base, groups: [{ name: "Pre-K", ratio: 10, capacity: 20, enrolled: 4, weeklyTuition: 250 }] });
  assert.ok(r.findings.some((x) => /free seats before the next hire/.test(x.title)));
});

test("break-even occupancy is the first fill level with profit >= 0", () => {
  const r = calculateCenter(base);
  assert.ok(r.breakEvenPct > 0 && r.breakEvenPct <= 100);
  const worse = calculateCenter({ ...base, fixedMonthly: 400000 });
  assert.equal(worse.breakEvenPct, null);
  assert.equal(worse.breakEvenChildren, null);
});

test("a loss produces a high finding and a tuition rise that closes it", () => {
  const r = calculateCenter({ ...base, fixedMonthly: 9000 });
  assert.ok(r.profit < 0);
  assert.equal(r.findings[0].severity, "high");
  const raised = calculateCenter({ ...base, fixedMonthly: 9000, groups: [{ ...base.groups[0], weeklyTuition: 300 * (1 + r.tuitionRisePct / 100) }] });
  assert.ok(Math.abs(raised.profit) < 5);
});

test("coverage factor: a 10 hour day on 8 hour shifts costs 25% more staff", () => {
  const a = calculateCenter(base).staff;
  const b = calculateCenter({ ...base, hoursOpenPerDay: 10 }).staff;
  assert.ok(Math.abs(b / a - 1.25) < 1e-9);
});

test("collection rate scales revenue only", () => {
  const a = calculateCenter(base), b = calculateCenter({ ...base, collectionPct: 90 });
  assert.ok(Math.abs(b.revenue / a.revenue - 0.9) < 1e-9);
  assert.equal(b.staff, a.staff);
});

test("bad input is rejected with a message, not NaN", () => {
  assert.match(calculateCenter({ ...base, groups: [] }).error, /at least one/);
  assert.match(calculateCenter({ ...base, groups: [{ name: "X", ratio: 0, capacity: 5, enrolled: 1, weeklyTuition: 1 }] }).error, /ratio/);
  assert.match(calculateCenter({ ...base, groups: [{ name: "X", ratio: 4, capacity: 5, enrolled: 9, weeklyTuition: 1 }] }).error, /above licensed capacity/);
  assert.match(calculateCenter({ ...base, hourlyWage: "" }).error, /hourly wage/);
});

test("ladder rises with occupancy overall and summary text states break-even", () => {
  const r = calculateCenter(base);
  assert.ok(r.ladder[5].profit > r.ladder[0].profit);
  assert.match(summaryText(r), /Break-even/);
});

// Quality audit round 157 (portfolio/quality/audits/2026-12-05-childcare-center-break-even-calculator.json):
// the first zero crossing was reported as "the" break-even even when a ratio cliff above it loses money again.
const sawtooth = { ...base, fixedMonthly: 4000, groups: [{ name: "Pre-K", ratio: 10, capacity: 20, enrolled: 10, weeklyTuition: 200 }] };

test("a ratio cliff above the first crossing gives a separate sustained break-even", () => {
  // Hand check: teacher = 16*8*5*(52/12)*1.12 = 3,106.13/mo; a child = 200*52/12 = 866.67/mo.
  // 9 children, 1 teacher: 7,800 - 3,106.13 - 4,000 = +693.87; 11 children, 2 teachers: 9,533.33 - 6,212.27 - 4,000 = -678.93;
  // 12 children: 10,400 - 6,212.27 - 4,000 = +187.73, and every fill above 12 is higher.
  const r = calculateCenter(sawtooth);
  assert.equal(r.breakEvenPct, 43);
  assert.equal(r.breakEvenChildren, 9);
  assert.equal(r.sustainedBreakEvenPct, 58);
  assert.equal(r.sustainedBreakEvenChildren, 12);
  assert.ok(r.findings.some((f) => /Break-even is not one number: 9 children first, 12 to stay there/.test(f.title)));
  assert.match(summaryText(r), /every fill level from about 12 children/);
});

test("with no cliff above the crossing the two break-evens agree and no extra finding appears", () => {
  const r = calculateCenter(base);
  assert.equal(r.sustainedBreakEvenPct, r.breakEvenPct);
  assert.ok(!r.findings.some((f) => /not one number/.test(f.title)));
});

test("break-even is the exact first level where profit is zero or better", () => {
  // base: 1 teacher covers 1-6 children (3,106.13/mo), 1,300/mo per child; fixed 6,000.
  // 7 children (58%) need 2 teachers: 9,100 - 6,212.27 - 6,000 < 0; 12 children: 15,600 - 6,212.27 - 6,000 = +3,387.73;
  // 11: 14,300 - 12,212.27 = +2,087.73; 10: 13,000 - 12,212.27 = +787.73; 9: 11,700 - 12,212.27 < 0. So 10 children, first reached at 80% (round(12 * 0.80) = 10).
  const r = calculateCenter(base);
  assert.equal(r.breakEvenChildren, 10);
  assert.equal(r.breakEvenPct, 80);
});

test("absence cover, per-child costs and director pay all reach profit", () => {
  const a = calculateCenter(base);
  assert.ok(Math.abs(calculateCenter({ ...base, absencePct: 10 }).staff / a.staff - 1.1) < 1e-9);
  assert.ok(Math.abs(a.profit - calculateCenter({ ...base, variablePerChildMonth: 100 }).profit - 600) < 1e-6);
  assert.ok(Math.abs(a.profit - calculateCenter({ ...base, directorMonthly: 5000 }).profit - 5000) < 1e-6);
});
