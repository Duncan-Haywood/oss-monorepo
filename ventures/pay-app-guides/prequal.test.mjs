// prequal.mjs worked by hand: OSHA incidence rates, EMR, papers' dates and bonding capacity; and the
// page's sample, plus the page's PayApps claims bound to the app's own company documents file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OSHA_BASE_HOURS, EXPIRING_DAYS, bondingFit, check, daysBetween, documentStatus, incidenceRate, isIsoDate, oshaRates, parseDocuments, parseMoney, parseNumber, parseOshaYears, summaryText, usd } from "./prequal.mjs";

const page = readFileSync(new URL("subcontractor-prequalification.html", import.meta.url), "utf8");
const docsTs = readFileSync(new URL("../payapps/apps/payapps/src/shared/company-documents.ts", import.meta.url), "utf8");

test("OSHA's formula: cases x 200,000 / hours, two decimals", () => {
  assert.equal(OSHA_BASE_HOURS, 200000);
  // OSHA's own kind of example: 11 cases in 130,000 hours = 16.92.
  assert.equal(incidenceRate(11, 130000), 16.92);
  assert.equal(incidenceRate(3, 104000), 5.77); // 5.769...
  assert.equal(incidenceRate(0, 50000), 0);
  assert.equal(incidenceRate(2, 200000), 2);
  assert.equal(incidenceRate(1, 0), null);
});

test("numbers and amounts parse, and refuse nonsense", () => {
  assert.equal(parseNumber("104,000"), 104000);
  assert.equal(parseNumber(""), null);
  assert.throws(() => parseNumber("-3"));
  assert.throws(() => parseNumber("lots"));
  assert.equal(parseMoney("$1,500,000"), 1500000);
  assert.equal(parseMoney("2.5M"), 2500000);
  assert.equal(parseMoney("750k"), 750000);
  assert.equal(parseMoney(" "), null);
  for (const v of ["-5", "1e6", "abc", "$"]) assert.throws(() => parseMoney(v), v);
});

test("OSHA years: header skipped, tabs read, bad lines reported by number, newest first", () => {
  const { years, errors } = parseOshaYears("Year,Hours,Recordable,DART,Deaths\n2023,88000,1,0\n2025\t104,000\t3\t1\t0\nlast year,1,1,1\n2024,96500,2,3\n2022,0,0,0\n2021,5000,1.5,0\n2023,1,0,0");
  assert.deepEqual(years.map((y) => y.year), [2025, 2023]);
  assert.deepEqual(years[0], { year: 2025, hours: 104000, recordable: 3, dart: 1, fatalities: 0 });
  assert.deepEqual(errors, [
    "Line 4: start with the year, e.g. 2025",
    "Line 5: DART cases are part of the recordable cases, so cannot be more",
    "Line 6: hours worked must be more than 0",
    "Line 7: case counts are whole numbers",
    "Line 8: 2023 is listed twice",
  ]);
});

test("commas: quoted cells stay whole, a thousands comma cut in two is refused, not misread", () => {
  const { years, errors } = parseOshaYears('2025,"104,000",3,1,0\n2024,96,500,2,1\n2023,88000,1,0\n2022,"88000,1,0');
  assert.deepEqual(years.map((y) => [y.year, y.hours]), [[2025, 104000], [2023, 88000]]);
  assert.deepEqual(errors, [
    "Line 2: 96,500 looks like a number with a thousands comma: write 96500, or put it in double quotes",
    "Line 4: a double quote is never closed",
  ]);
  const d = parseDocuments('"License, CA C-10",2027-06-30');
  assert.deepEqual(d.docs, [{ name: "License, CA C-10", expires: "2027-06-30" }]);
});

test("the combined rate sums cases and hours, it is not the average of the yearly rates", () => {
  // A small bad year: 2 cases in 10,000 hours (TRIR 40) and a big clean one, 0 in 190,000.
  const r = oshaRates([{ year: 2025, hours: 10000, recordable: 2, dart: 1, fatalities: 0 }, { year: 2024, hours: 190000, recordable: 0, dart: 0, fatalities: 0 }]);
  assert.deepEqual(r.rows.map((x) => x.trir), [40, 0]);
  assert.equal(r.combined.trir, 2); // 2 x 200,000 / 200,000; the average of the rates would say 20
  assert.equal(r.combined.dartRate, 1);
});

test("papers: dates checked, expired on the day, expiring within 30 days", () => {
  assert.equal(EXPIRING_DAYS, 30);
  assert.ok(isIsoDate("2028-02-29") && !isIsoDate("2027-02-29") && !isIsoDate("06/30/2027"));
  assert.equal(daysBetween("2026-12-01", "2026-12-31"), 30);
  assert.equal(documentStatus("2026-12-01", "2026-12-01"), "expired");
  assert.equal(documentStatus("2026-11-30", "2026-12-01"), "expired");
  assert.equal(documentStatus("2026-12-31", "2026-12-01"), "expiring");
  assert.equal(documentStatus("2027-01-01", "2026-12-01"), "current");
  assert.equal(documentStatus(null, "2026-12-01"), "no_expiry");
  const { docs, errors } = parseDocuments("Document,Expires\nW-9,\nSafety program,none\nLicense,2027-06-30\nBad,June 2027\n,2027-01-01");
  assert.deepEqual(docs, [{ name: "W-9", expires: null }, { name: "Safety program", expires: null }, { name: "License", expires: "2027-06-30" }]);
  assert.deepEqual(errors, ['Line 5: "June 2027" is not a date: write it as 2027-06-30, or leave it blank', "Line 6: needs the paper's name"]);
});

test("bonding: the job against the single limit, backlog plus job against the aggregate", () => {
  assert.deepEqual(bondingFit({ single: 1500000, aggregate: 4000000, backlog: 2900000, job: 1200000 }),
    { single: 1500000, aggregate: 4000000, backlog: 2900000, job: 1200000, singleOk: true, aggregateOk: false, aggregateLeft: 1100000 });
  const exact = bondingFit({ single: 1000000, aggregate: 3000000, backlog: 2000000, job: 1000000 });
  assert.equal(exact.singleOk, true); // at the limit is within it
  assert.equal(exact.aggregateOk, true);
  assert.equal(bondingFit({ aggregate: 3000000 }).aggregateLeft, 3000000);
  assert.equal(bondingFit({}).singleOk, null);
  assert.equal(usd(1100000), "$1,100,000");
  assert.equal(usd(-50.5), "-$50.5");
});

function sample() {
  const val = (id) => page.match(new RegExp(`id="${id}"[^>]*value="([^"]*)"`))[1];
  const area = (id) => page.match(new RegExp(`<textarea id="${id}"[^>]*>([\\s\\S]*?)</textarea>`))[1];
  return {
    oshaText: area("pq-osha"),
    docsText: area("pq-docs"),
    emrs: ["pq-emr1", "pq-emr2", "pq-emr3"].map((id) => parseNumber(val(id))),
    maxEmr: parseNumber(val("pq-maxemr")),
    maxTrir: parseNumber(val("pq-maxtrir")),
    maxDart: parseNumber(val("pq-maxdart")),
    asOf: val("pq-asof"),
    bonding: { single: parseMoney(val("pq-single")), aggregate: parseMoney(val("pq-aggregate")), backlog: parseMoney(val("pq-backlog")), job: parseMoney(val("pq-job")) },
  };
}

test("the page's sample worked by hand", () => {
  const res = check(sample());
  assert.deepEqual(res.errors, []);
  // 2025: 3 x 200,000 / 104,000 = 5.77, DART 1 -> 1.92. 2024: 2 / 96,500 -> 4.15, 1 -> 2.07.
  // 2023: 1 / 88,000 -> 2.27, 0. Combined: 6 and 2 cases in 288,500 hours -> 4.16 and 1.39.
  assert.deepEqual(res.osha.rows.map((r) => [r.year, r.trir, r.dartRate]), [[2025, 5.77, 1.92], [2024, 4.15, 2.07], [2023, 2.27, 0]]);
  assert.deepEqual([res.osha.combined.hours, res.osha.combined.trir, res.osha.combined.dartRate], [288500, 4.16, 1.39]);
  // 2025's TRIR is over the sample GC's 5.0; the aggregate is short by $100,000; the business
  // EMR went up from 0.88 to 0.94 (under the GC's 1.00); the business license is 30 days out.
  assert.deepEqual(res.flags.map((f) => f.level), ["stop", "stop", "check", "check"]);
  assert.match(res.flags[0].text, /^2025 TRIR 5\.77 is above the GC's limit of 5/);
  assert.match(res.flags[1].text, /\$2,900,000 plus this job \(\$1,200,000\) is over the aggregate limit \(\$4,000,000\): \$1,100,000 is left/);
  assert.match(res.flags[2].text, /^EMR went up from 0\.88 to 0\.94/);
  assert.match(res.flags[3].text, /^City business license expires 2026-12-31, in 30 days/);
  assert.equal(res.ready, false);
  const text = summaryText(res);
  assert.match(text, /^2025: 104,000 hours, 3 recordable, 1 DART, 0 fatalities; TRIR 5\.77, DART 1\.92$/m);
  assert.match(text, /^3 years combined: TRIR 4\.16, DART 1\.39$/m);
  assert.match(text, /^EMR, newest first: 0\.94, 0\.88, 0\.91$/m);
  assert.match(text, /^W-9: no expiry date$/m);
  // The page's own prose quotes these figures.
  for (const s of ["5.77", "4.16", "$1,100,000"]) assert.ok(page.includes(s), s);
});

test("flags for the gaps a reviewer stops on", () => {
  const base = { oshaText: "", docsText: "", emrs: [], asOf: "2026-12-01" };
  const empty = check(base);
  assert.deepEqual(empty.flags.map((f) => f.level), ["check", "check", "check"]);
  assert.match(empty.flags[0].text, /29 CFR 1904\.1/);
  assert.equal(empty.ready, true); // nothing wrong, only things missing
  const r = check({ ...base, oshaText: "2025,50000,2,1,1\n2023,40000,0,0", emrs: [1.12], docsText: "License,2026-12-01" });
  const texts = r.flags.map((f) => f.text);
  assert.ok(texts.some((t) => /1 work-related death/.test(t)));
  assert.ok(texts.some((t) => /License expired 2026-12-01/.test(t)));
  assert.ok(texts.some((t) => /skip from 2023 to 2025/.test(t)));
  assert.ok(texts.some((t) => /Current EMR 1\.12 is above 1\.00 \(a debit mod/.test(t)));
  assert.equal(r.flags[0].level, "stop");
  assert.throws(() => check({ ...base, emrs: [12] }), /not a modification factor/);
  assert.throws(() => check({ ...base, asOf: "soon" }));
  const lim = check({ ...base, oshaText: "2025,100000,1,1", maxDart: 1.5 });
  assert.match(lim.flags.find((f) => f.level === "stop").text, /2025 DART rate 2\.00 is above the GC's limit of 1\.5/);
});

test("what the page says PayApps keeps is in the app's company documents file", () => {
  for (const kind of ["contractor_license", "business_license", "w9", "bonding_letter", "safety_program", "emr_letter", "osha_300a", "diversity_certification"]) {
    assert.ok(docsTs.includes(`"${kind}"`), kind);
  }
  assert.match(docsTs, /COMPANY_DOCUMENT_EXPIRING_DAYS = 30;/);
  assert.match(docsTs, /prequalificationSummary|prequalification summary/);
  assert.match(page, /does not check a license with the state board/);
  assert.match(page, /Turn usage counting off/);
  assert.match(page, /guide_prequal_viewed/);
  assert.match(page, /not legal/);
});
