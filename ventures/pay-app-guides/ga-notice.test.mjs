import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noticeDates, whoSends, letterText, ROLES, JOBS } from "./ganotice.mjs";

const STATUTE = readFileSync(new URL("./sources/ga-44-14-361-5.txt", import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ").trim();
const FLAT = flat(STATUTE.split("\n").filter((l) => !l.startsWith("#")).join(" "));
const PAGE = readFileSync(new URL("./georgia-notice-to-contractor.html", import.meta.url), "utf8");
const MODULE = readFileSync(new URL("./ganotice.mjs", import.meta.url), "utf8");
const ENTITIES = { "&amp;": "&", "&#x27;": "'", "&#39;": "'" };
const decode = (s) => s.replace(/&amp;|&#x27;|&#39;/g, (e) => ENTITIES[e]);

test("every quoted phrase on the page and in the calculator is in § 44-14-361.5", () => {
  const quotes = [...PAGE.matchAll(/“([^”]+)”/g), ...MODULE.matchAll(/“([^”]+)”/g)].map((m) => decode(m[1]));
  assert.ok(quotes.length >= 15, `found ${quotes.length} quotes`);
  for (const q of quotes) assert.ok(!q.includes("<"), `keep markup outside the quote marks: "${q}"`);
  for (const q of quotes) assert.ok(FLAT.includes(flat(q)), `not in the statute: "${q}"`);
});

test("the source file is the whole section, (a) to (e)", () => {
  for (const s of ["(a) To make good", "(b) Not later than 15 days", "(c) A notice to contractor", "(d) The failure to file", "(e) The clerk of each superior court"]) assert.ok(STATUTE.includes(s), s);
});

test("the FAQ JSON-LD says what the visible FAQ says", () => {
  const ld = JSON.parse(PAGE.match(/<script type="application\/ld\+json">(\{"@context": "https:\/\/schema.org", "@type": "FAQPage"[\s\S]*?)<\/script>/)[1]);
  const faq = PAGE.slice(PAGE.indexOf('<section class="card" id="faq">'));
  for (const q of ld.mainEntity) {
    assert.ok(faq.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(faq.includes(`<p>${q.acceptedAnswer.text.replace(/&/g, "&amp;")}</p>`), q.name);
  }
});

test("30 days from first delivery, or from a later filing", () => {
  assert.equal(noticeDates({ first: "2026-11-02" }).lastDay, "2026-12-02");
  const late = noticeDates({ first: "2026-11-02", filed: "2026-11-20" });
  assert.equal(late.lastDay, "2026-12-20");
  assert.match(late.rule, /whichever is later|later/);
  // A filing before first delivery does not move the date.
  assert.equal(noticeDates({ first: "2026-11-02", filed: "2026-10-01" }).lastDay, "2026-12-02");
});

test("a weekend last day is named, not moved", () => {
  const r = noticeDates({ first: "2026-11-05" });
  assert.equal(r.lastDay, "2026-12-05");
  assert.equal(r.weekday, "Saturday");
  assert.ok(r.notes.some((n) => /does not move/.test(n)));
});

test("sent on the last day is on time; a day later is late and claims no partial cover", () => {
  assert.equal(noticeDates({ first: "2026-11-02", sent: "2026-12-02" }).onTime, true);
  const r = noticeDates({ first: "2026-11-02", sent: "2026-12-03" });
  assert.equal(r.onTime, false);
  assert.equal(r.lateBy, 1);
  assert.equal(r.covers, undefined);
  assert.ok(r.notes.some((n) => /does not say a late notice keeps any part/.test(n)));
});

test("no copy within ten calendar days of a written request: the section does not apply", () => {
  assert.equal(noticeDates({ first: "2026-11-02", requested: "2026-10-20", received: "2026-10-30" }).inapplicable, undefined);
  const r = noticeDates({ first: "2026-11-02", requested: "2026-10-20", received: "2026-10-31" });
  assert.equal(r.copyDue, "2026-10-30");
  assert.equal(r.inapplicable, true);
  const waiting = noticeDates({ first: "2026-11-02", requested: "2026-10-20" });
  assert.ok(waiting.notes.some((n) => n.includes("by 2026-10-30")));
});

test("claim of lien 90 days after last work, with today's status", () => {
  const r = noticeDates({ first: "2026-11-02", last: "2027-03-19", today: "2027-06-10" });
  assert.equal(r.lienBy, "2027-06-17");
  assert.deepEqual(r.lienStatus, { daysLeft: 7, state: "open" });
  assert.ok(r.notes.some((n) => /two business days/.test(n) && /365 days/.test(n)));
});

test("bad and inconsistent dates are refused", () => {
  assert.equal(noticeDates({ first: "11/02/2026" }).errors.length, 1);
  assert.equal(noticeDates({ first: "2026-02-30" }).errors.length, 1);
  assert.equal(noticeDates({ first: "2026-11-02", sent: "soon" }).errors.length, 1);
  assert.equal(noticeDates({ first: "2026-11-02", last: "2026-10-01" }).errors.length, 1);
  assert.equal(noticeDates({ first: "2026-11-02", requested: "2026-10-20", received: "2026-10-10" }).errors.length, 1);
});

test("who sends: only a claimant without privity, only where a notice of commencement is filed", () => {
  assert.equal(whoSends("lower", "filed").needed, true);
  assert.equal(whoSends("lower", "none").needed, false);
  assert.equal(whoSends("sub", "filed").needed, false);
  assert.equal(whoSends("direct", "filed").needed, false);
  assert.equal(whoSends("lower", "public").needed, null);
  assert.equal(whoSends("nobody", "filed").needed, null);
  for (const role of Object.keys(ROLES)) for (const job of Object.keys(JOBS)) assert.ok(whoSends(role, job).why.length > 20);
});

test("the letter carries § 44-14-361.5(c)'s four items in order, blanks as lines", () => {
  const blank = letterText({}, "");
  const at = (s) => blank.indexOf(s);
  assert.ok(at("1. Name, address and telephone number") < at("2. Name and address of each person") && at("2. Name") < at("3. Name and location") && at("3.") < at("4. Description"));
  assert.match(blank, /Date: _{8,}/);
  assert.match(blank, /if known: not known/);
  const filled = letterText({ me: "Peach Supply\nMacon", value: "$1,000", owner: "Owner LLC" }, "2026-12-01");
  assert.match(filled, /Date: 2026-12-01/);
  assert.match(filled, /Peach Supply\nMacon/);
  assert.match(filled, /if known: \$1,000/);
  assert.match(filled, /Owner LLC/);
});

test("the page names its counters and links the Georgia waiver page", () => {
  for (const c of ["guide_ga_ntc_viewed", "ga_ntc_dated", "ga_ntc_printed"]) assert.ok(PAGE.includes(c), c);
  assert.ok(PAGE.includes('href="georgia-lien-waiver-forms.html"'));
  assert.ok(PAGE.includes("not legal, tax, accounting, or financial advice"));
});
