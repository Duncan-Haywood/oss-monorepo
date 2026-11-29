import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applies, noticeDates, draft, weekday, parseDate, FORM_ITEMS, FORM_STATEMENT, THRESHOLD } from "./nclienagent.mjs";

const STATUTE = readFileSync(new URL("./sources/nc-44a.txt", import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ").trim();
const FLAT = flat(STATUTE);
const PAGE = readFileSync(new URL("./north-carolina-notice-to-lien-agent.html", import.meta.url), "utf8");
const ENTITIES = { "&amp;": "&", "&#x27;": "'", "&#39;": "'" };
const decode = (s) => s.replace(/&amp;|&#x27;|&#39;/g, (e) => ENTITIES[e]);

// Dates counted by hand on a calendar.
test("the notice is due 15 calendar days after first furnishing; the weekday is named", () => {
  const r = noticeDates({ first: "2026-04-06", today: "2026-04-10" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.lastDay, "2026-04-21");
  assert.equal(r.weekday, "Tuesday");
  assert.equal(r.status.daysLeft, 11);
  assert.equal(r.notes.length, 0);
  const we = noticeDates({ first: "2026-04-03" });
  assert.equal(we.lastDay, "2026-04-18");
  assert.equal(we.weekday, "Saturday");
  assert.match(we.notes[0], /§ 103-5's carry-over/);
  assert.equal(noticeDates({ first: "2028-02-20" }).lastDay, "2028-03-06");
  assert.equal(noticeDates({ first: "2026-12-20" }).lastDay, "2027-01-04");
  assert.equal(weekday(parseDate("2026-11-29")), "Sunday");
});

test("received on the 15th day is on time; a day later is late and protects less", () => {
  const ok = noticeDates({ first: "2026-04-06", sent: "2026-04-21" });
  assert.equal(ok.onTime, true);
  assert.match(ok.protects, /§ 44A-11\.2\(l\)\(1\), \(m\)\(1\)/);
  assert.equal(ok.expires, "2031-04-21");
  const late = noticeDates({ first: "2026-04-06", sent: "2026-04-22" });
  assert.equal(late.onTime, false);
  assert.match(late.notes[0], /Late by 1 day\(s\)/);
  assert.match(late.notes[0], /§ 44A-11\.2\(o\)/);
  const early = noticeDates({ first: "2026-04-06", sent: "2026-03-30" });
  assert.equal(early.onTime, true);
  assert.match(early.notes.join(" "), /§ 44A-11\.2\(p\)/);
  // A notice delivered on 29 February: the earlier reading, 28 February five years on.
  assert.equal(noticeDates({ first: "2028-02-20", sent: "2028-02-29" }).expires, "2033-02-28");
});

test("claim of lien 120 days and suit 180 days after the last furnishing", () => {
  const r = noticeDates({ first: "2026-04-06", last: "2026-10-30", today: "2026-11-29" });
  assert.equal(r.fileBy, "2027-02-27");
  assert.equal(r.fileWeekday, "Saturday");
  assert.equal(r.sueBy, "2027-04-28");
  assert.equal(r.fileStatus.daysLeft, 90);
  assert.match(r.notes.join(" "), /§ 103-5 lets it be done on the next day the office is open/);
  assert.match(r.notes.join(" "), /§ 44A-12\(d\)/);
  const wd = noticeDates({ first: "2026-04-06", last: "2026-11-02" });
  assert.equal(wd.fileBy, "2027-03-02");
  assert.equal(wd.notes.some((n) => /120th day/.test(n)), false);
});

test("whether the job has a lien agent: $40,000, the owner's home, the posted name", () => {
  assert.equal(THRESHOLD, 40000);
  assert.equal(applies({ cost: "39,999" }).agent, false);
  assert.equal(applies({ cost: "$40,000" }).agent, true);
  assert.equal(applies({ cost: "" }).agent, true);
  assert.equal(applies({ cost: "1200000", ownerHome: true }).agent, false);
  assert.match(applies({ cost: "abc" }).error, /dollar amount/);
  const unposted = applies({ cost: "500000", posted: false });
  assert.equal(unposted.needed, false);
  assert.match(unposted.why, /§ 44A-11\.2\(b\), \(n\)/);
  for (const role of ["gc", "sub", "offsite", "design"]) assert.equal(applies({ role }).needed, true, role);
  assert.match(applies({ role: "gc" }).why, /§ 44A-7\(6a\)/);
  assert.match(applies({ role: "offsite" }).why, /three business days/);
  assert.match(applies({ role: "design" }).why, /§ 44A-11\.2\(h\)/);
});

test("bad input is named, never guessed", () => {
  assert.match(noticeDates({ first: "" }).errors[0], /first furnished/);
  assert.match(noticeDates({ first: "2026-02-30" }).errors[0], /first furnished/);
  assert.match(noticeDates({ first: "2026-04-06", sent: "4/20/2026" }).errors[0], /received your notice/);
  assert.match(noticeDates({ first: "2026-04-06", last: "2026-04-01" }).errors[0], /before the first/);
});

test("the draft is the statute's form, word for word, with blanks named", () => {
  const empty = draft({});
  assert.equal(empty.missing.length, 4);
  assert.ok(empty.text.startsWith("NOTICE TO LIEN AGENT"));
  for (const [, label] of FORM_ITEMS) assert.ok(FLAT.includes(flat(label)), `form item not in § 44A-11.2(i): ${label}`);
  assert.ok(FLAT.includes(FORM_STATEMENT), "statement");
  assert.ok(FLAT.includes("NOTICE TO LIEN AGENT(1)"), "the form heading");
  const full = draft({ agent: "Example Title Co.", claimant: "Piedmont Mechanical LLC, 410 W Morgan St, Raleigh, NC 27603, 919-555-0142", hiredBy: "Triangle Builders Inc.", property: "Morgan Street Lofts, 512 W Morgan St, Raleigh", dated: "2026-04-14" });
  assert.deepEqual(full.missing, []);
  assert.match(full.text, /\(4\) I give notice of my right/);
  assert.match(full.text, /Dated: 2026-04-14/);
  assert.deepEqual(draft({ agent: "x", claimant: "Piedmont Mechanical LLC", hiredBy: "x", property: "x" }).missing, ["a telephone number in your details (item 1 asks for one)"]);
});

test("the lien rule matches PayApps' North Carolina entry", () => {
  const src = readFileSync(new URL("../payapps/apps/payapps/src/shared/lien-deadline.ts", import.meta.url), "utf8");
  const nc = src.slice(src.indexOf("  NC: {"), src.indexOf("  NY: {"));
  assert.match(nc, /days_after_last", days: 120/);
  assert.match(nc, /§ 44A-12\(b\)/);
  assert.match(nc, /§ 44A-11\.2/);
  assert.match(nc, /180 days after your last furnishing \(§ 44A-13\)/);
});

test("every quoted phrase on the page is in the statute", () => {
  const quotes = [...PAGE.matchAll(/“([^”]+)”/g)].map((m) => decode(m[1]));
  assert.ok(quotes.length >= 10, `found ${quotes.length} quotes`);
  for (const q of quotes) assert.ok(!q.includes("<"), `keep markup outside the quote marks: "${q}"`);
  for (const q of quotes) assert.ok(FLAT.includes(flat(q)), `not in the statute: "${q}"`);
  const mod = readFileSync(new URL("./nclienagent.mjs", import.meta.url), "utf8");
  for (const [, q] of mod.matchAll(/“([^”]+)”/g)) assert.ok(FLAT.includes(flat(q)), `module quote not in the statute: "${q}"`);
});

test("the snapshot has every section the page cites, and the page links each on ncleg.gov", () => {
  for (const s of ["Chapter_44A/GS_44A-7", "Chapter_44A/GS_44A-8", "Chapter_44A/GS_44A-10", "Chapter_44A/GS_44A-11", "Chapter_44A/GS_44A-11.1", "Chapter_44A/GS_44A-11.2", "Chapter_44A/GS_44A-12", "Chapter_44A/GS_44A-13", "Chapter_44A/GS_44A-23", "Chapter_103/GS_103-5"]) {
    assert.ok(STATUTE.includes(`===== https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/${s}.html`), s);
    assert.ok(PAGE.includes(`href="https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/${s}.html"`), s);
  }
  assert.match(PAGE, /read <strong>2026-11-29<\/strong>/);
  for (const id of ["role", "cost", "ownerHome", "posted", "first", "sent", "last", "today"]) assert.match(PAGE, new RegExp(`<label for="${id}">`), id);
  assert.match(PAGE, /href="north-carolina-payment-bond-claims\.html"/);
});
