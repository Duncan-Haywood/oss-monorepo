import { test } from "node:test";
import assert from "node:assert/strict";
import {
  finalPaycheckDeadline,
  formatDate,
  money,
  STATE_RULES,
  GENERAL_DEFAULT,
} from "./calc.mjs";

test("California: fired employee is due the same day", () => {
  const r = finalPaycheckDeadline({ state: "CA", separationType: "involuntary", separationDate: "2026-10-01" });
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 1))));
});

test("California: voluntary quit WITH 72 hours' notice is due the last day worked (same day)", () => {
  const r = finalPaycheckDeadline({
    state: "CA", separationType: "voluntary", noticeGiven: true, separationDate: "2026-10-01",
  });
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 1))));
  assert.match(r.findings.map((f) => f.title).join(" | "), /72\+ hours' notice/);
});

test("California: voluntary quit WITHOUT notice is due within 3 calendar days", () => {
  const r = finalPaycheckDeadline({
    state: "CA", separationType: "voluntary", noticeGiven: false, separationDate: "2026-10-01",
  });
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 4))));
});

test("Colorado: fired is immediate, voluntary quit uses the next payday", () => {
  const fired = finalPaycheckDeadline({ state: "CO", separationType: "involuntary", separationDate: "2026-10-01" });
  assert.equal(formatDate(fired.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 1))));

  const quit = finalPaycheckDeadline({
    state: "CO", separationType: "voluntary", separationDate: "2026-10-01", nextPaydayDate: "2026-10-15",
  });
  assert.equal(formatDate(quit.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 15))));
});

test("Texas: fired employee is due within 6 calendar days", () => {
  const r = finalPaycheckDeadline({ state: "TX", separationType: "involuntary", separationDate: "2026-10-01" });
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 7))));
});

test("Arizona: fired employee gets the earlier of 7 business days or the next payday", () => {
  // 2026-10-01 is a Thursday. +7 business days = 2026-10-12 (Mon).
  const noPayday = finalPaycheckDeadline({ state: "AZ", separationType: "involuntary", separationDate: "2026-10-01" });
  assert.equal(formatDate(noPayday.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 12))));

  const earlyPayday = finalPaycheckDeadline({
    state: "AZ", separationType: "involuntary", separationDate: "2026-10-01", nextPaydayDate: "2026-10-05",
  });
  assert.equal(formatDate(earlyPayday.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 5))));
});

test("Montana: fired employee defaults to immediate, capped by the earlier-of rule", () => {
  const r = finalPaycheckDeadline({ state: "MT", separationType: "involuntary", separationDate: "2026-10-01" });
  // With no payday entered, the earlier-of resolves to the same day (immediate) vs. 15 days -- same day wins.
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 1))));
});

test("Montana: voluntary quit is the earlier of the next payday or 15 days", () => {
  const r = finalPaycheckDeadline({
    state: "MT", separationType: "voluntary", separationDate: "2026-10-01", nextPaydayDate: "2026-10-30",
  });
  // 15 calendar days = 2026-10-16, earlier than the 2026-10-30 payday.
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 16))));
});

test("Nevada: voluntary quit is the earlier of the next payday or 7 days", () => {
  const r = finalPaycheckDeadline({
    state: "NV", separationType: "voluntary", separationDate: "2026-10-01", nextPaydayDate: "2026-10-30",
  });
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 8))));
});

test("Minnesota: fired with a written demand uses the 24-hour clock from the demand date", () => {
  const r = finalPaycheckDeadline({
    state: "MN", separationType: "involuntary", demandMade: true,
    separationDate: "2026-10-01", demandDate: "2026-10-03",
  });
  assert.equal(r.deadlineDate.getTime(), new Date(Date.UTC(2026, 9, 4)).getTime());
});

test("Minnesota: fired with no demand falls back to the next scheduled payday", () => {
  const r = finalPaycheckDeadline({
    state: "MN", separationType: "involuntary", demandMade: false,
    separationDate: "2026-10-01", nextPaydayDate: "2026-10-15",
  });
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 15))));
});

test("Illinois and New York both use the next-payday rule for either separation type", () => {
  for (const state of ["IL", "NY"]) {
    for (const separationType of ["involuntary", "voluntary"]) {
      const r = finalPaycheckDeadline({ state, separationType, separationDate: "2026-10-01", nextPaydayDate: "2026-10-15" });
      assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 15))), `${state}/${separationType}`);
    }
  }
});

test("an unrecognized or missing state falls back to the general next-payday default", () => {
  const r = finalPaycheckDeadline({ state: "ZZ", separationType: "involuntary", separationDate: "2026-10-01", nextPaydayDate: "2026-10-15" });
  assert.equal(r.isOther, true);
  assert.equal(r.stateName, GENERAL_DEFAULT.name);
  assert.equal(formatDate(r.deadlineDate), formatDate(new Date(Date.UTC(2026, 9, 15))));
});

test("PTO payout: required states (CA, CO, MA, MT, IL) flag it as high severity and compute an amount", () => {
  for (const state of ["CA", "CO", "MA", "MT", "IL"]) {
    const r = finalPaycheckDeadline({
      state, separationType: "involuntary", separationDate: "2026-10-01",
      accruedPtoHours: 40, hourlyRate: 25,
    });
    assert.equal(r.ptoPayoutRequired, true, state);
    assert.equal(r.ptoPayoutAmount, 1000, state);
    assert.ok(r.findings.some((f) => f.severity === "high" && /requires accrued unused vacation/.test(f.title)), state);
  }
});

test("PTO payout: policy states (TX, NY, WA, NV, AZ, MN) never compute a mandatory amount", () => {
  for (const state of ["TX", "NY", "WA", "NV", "AZ", "MN"]) {
    const r = finalPaycheckDeadline({
      state, separationType: "involuntary", separationDate: "2026-10-01",
      accruedPtoHours: 40, hourlyRate: 25,
    });
    assert.equal(r.ptoPayoutRequired, false, state);
    assert.equal(r.ptoPayoutAmount, 0, state);
  }
});

test("every finding set always includes the 'not a full determination' caveat", () => {
  for (const state of [...Object.keys(STATE_RULES), "OTHER"]) {
    const r = finalPaycheckDeadline({ state, separationType: "involuntary", separationDate: "2026-10-01" });
    const titles = r.findings.map((f) => f.title).join(" | ");
    assert.match(titles, /not a full wage-and-hour determination/i, `missing caveat for ${state}`);
  }
});

test("a missing separation date is flagged and produces no crash", () => {
  const r = finalPaycheckDeadline({ state: "CA", separationType: "involuntary", separationDate: "" });
  assert.equal(r.deadlineDate, null);
  assert.match(r.findings.map((f) => f.title).join(" | "), /Enter a separation date/);
});

test("a missing next payday on a next-payday-based rule is flagged rather than guessed", () => {
  const r = finalPaycheckDeadline({ state: "NY", separationType: "involuntary", separationDate: "2026-10-01" });
  assert.equal(r.deadlineDate, null);
  assert.match(r.findings.map((f) => f.title).join(" | "), /Enter the next scheduled payday/);
});

test("negative accrued hours or rate are treated as zero, never negative", () => {
  const r = finalPaycheckDeadline({
    state: "CA", separationType: "involuntary", separationDate: "2026-10-01",
    accruedPtoHours: -10, hourlyRate: -5,
  });
  assert.equal(r.accruedHours, 0);
  assert.equal(r.hourlyRate, 0);
  assert.equal(r.ptoPayoutAmount, 0);
});

test("money() formats to the cent with a leading minus and no double sign", () => {
  assert.equal(money(1234), "$1,234.00");
  assert.equal(money(1000), "$1,000.00");
  assert.equal(money(-84), "-$84.00");
  assert.equal(money(0), "$0.00");
});

test("STATE_RULES has all eighteen modeled jurisdictions with a name and citation", () => {
  for (const key of Object.keys(STATE_RULES)) {
    const s = STATE_RULES[key];
    assert.equal(typeof s.name, "string");
    assert.equal(typeof s.citation, "string");
    assert.ok(["required", "policy"].includes(s.ptoPayout), key);
  }
  assert.equal(Object.keys(STATE_RULES).length, 18);
});

test("formatDate returns null for a null date and a stable string otherwise", () => {
  assert.equal(formatDate(null), null);
  assert.equal(formatDate(new Date(Date.UTC(2026, 0, 1))), "Thu, Jan 1, 2026");
});

test("a separation date of 30 February gives no deadline rather than one computed from 2 March", () => {
  const r = finalPaycheckDeadline({ state: "CA", separationType: "involuntary", separationDate: "2026-02-30" });
  assert.equal(r.deadlineDate, null);
  const ok = finalPaycheckDeadline({ state: "CA", separationType: "involuntary", separationDate: "2024-02-29" });
  assert.equal(ok.deadlineDate.toISOString().slice(0, 10), "2024-02-29");
});

// Quality audit 2026-11-30, defect 0: the "Other" fallback gave the next
// payday for jurisdictions whose discharge deadline is earlier. They are now
// modelled; expected dates are recomputed by hand from each statute.
const iso = (r) => (r.deadlineDate ? r.deadlineDate.toISOString().slice(0, 10) : null);
const fired = (state, extra = {}) => finalPaycheckDeadline({
  state, separationType: "involuntary", separationDate: "2026-11-20", nextPaydayDate: "2026-12-04", ...extra,
});

test("Oregon discharge on Fri 2026-11-20 is due Mon 2026-11-23, not the 2026-12-04 payday (ORS 652.140(1))", () => {
  const r = fired("OR");
  assert.equal(iso(r), "2026-11-23");
  assert.equal(r.isOther, false);
  assert.match(r.citation, /ORS 652\.140/);
});

test("Oregon quit: 48h notice -> last day worked; no notice -> earlier of 5 business days or next payday", () => {
  const base = { state: "OR", separationType: "voluntary", separationDate: "2026-11-20", nextPaydayDate: "2026-12-04" };
  assert.equal(iso(finalPaycheckDeadline({ ...base, noticeGiven: true })), "2026-11-20");
  assert.equal(iso(finalPaycheckDeadline({ ...base, noticeGiven: false })), "2026-11-27");
  assert.equal(iso(finalPaycheckDeadline({ ...base, nextPaydayDate: "2026-11-25" })), "2026-11-25");
  assert.match(finalPaycheckDeadline(base).ruleLabel, /48 hours/);
});

test("CT, HI and DC discharge: next business day (Fri -> Mon)", () => {
  for (const s of ["CT", "HI", "DC"]) assert.equal(iso(fired(s)), "2026-11-23", s);
});

test("Utah 24 hours and Vermont/New Hampshire 72 hours after a discharge", () => {
  assert.equal(iso(fired("UT")), "2026-11-21");
  assert.equal(iso(fired("VT")), "2026-11-23");
  assert.equal(iso(fired("NH")), "2026-11-23");
});

test("DC quit: earlier of next payday or 7 days (D.C. Code 32-1303(2))", () => {
  const q = (payday) => iso(finalPaycheckDeadline({ state: "DC", separationType: "voluntary", separationDate: "2026-11-20", nextPaydayDate: payday }));
  assert.equal(q("2026-12-04"), "2026-11-27");
  assert.equal(q("2026-11-24"), "2026-11-24");
});

test("a quit in the seven new jurisdictions other than OR and DC is the next payday", () => {
  for (const s of ["CT", "HI", "UT", "VT", "NH"]) {
    const r = finalPaycheckDeadline({ state: s, separationType: "voluntary", separationDate: "2026-11-20", nextPaydayDate: "2026-12-04" });
    assert.equal(iso(r), "2026-12-04", s);
  }
});

test("unlisted state still gets a high-severity 'not modelled' warning", () => {
  const r = fired("OTHER");
  const high = r.findings.filter((f) => f.severity === "high").map((f) => f.title + " " + f.detail).join(" | ");
  assert.match(high, /not modelled/);
  assert.equal(iso(r), "2026-12-04");
  assert.doesNotMatch(r.citation, /No state-specific statute found/);
});

// Defect 5: a payday before the separation became the deadline silently.
test("a next payday before the separation date is ignored with a high warning", () => {
  const r = finalPaycheckDeadline({ state: "NV", separationType: "voluntary", separationDate: "2026-11-30", nextPaydayDate: "2026-11-15" });
  assert.equal(iso(r), "2026-12-07");
  assert.ok(r.findings.some((f) => f.severity === "high" && /before the separation date/.test(f.title)));
});

// Defect 6: an impossible date was reported as missing.
test("an impossible separation date is reported as invalid, a blank one as missing", () => {
  const bad = finalPaycheckDeadline({ state: "CA", separationDate: "2026-02-30" });
  assert.ok(bad.findings.some((f) => f.severity === "high" && /not a valid date/.test(f.title)));
  const blank = finalPaycheckDeadline({ state: "CA", separationDate: "" });
  assert.ok(blank.findings.some((f) => /Enter a separation date/.test(f.title)));
});

test("unlisted state never says vacation payout is not required, and names NE, LA and ND", () => {
  const r = finalPaycheckDeadline({ state: "OTHER", separationType: "voluntary", separationDate: "2026-11-20" });
  const text = r.findings.map((f) => f.title + " " + f.detail).join(" | ");
  assert.doesNotMatch(text, /does not require accrued unused vacation/);
  assert.match(text, /Nebraska/);
  assert.match(text, /Louisiana/);
  assert.match(text, /North Dakota/);
});

test("use-it-or-lose-it forfeiture bar is stated for CA and CO only, not MA or IL", () => {
  const ptoText = (state) => finalPaycheckDeadline({ state, separationType: "involuntary", separationDate: "2026-10-01" })
    .findings.filter((f) => /vacation/.test(f.title)).map((f) => f.detail).join(" ");
  assert.match(ptoText("CA"), /cannot be forfeited/);
  assert.match(ptoText("CO"), /cannot be forfeited/);
  assert.doesNotMatch(ptoText("MA"), /cannot be forfeited/);
  assert.doesNotMatch(ptoText("IL"), /cannot be forfeited/);
});

test("California results name the Lab. Code 203 waiting-time penalty", () => {
  const r = finalPaycheckDeadline({ state: "CA", separationType: "involuntary", separationDate: "2026-10-01" });
  assert.ok(r.findings.some((f) => /§ 203/.test(f.detail) && /30 days/.test(f.detail)));
});
