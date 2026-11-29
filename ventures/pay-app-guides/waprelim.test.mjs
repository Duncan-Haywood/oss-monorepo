import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noticeDates, whoSends, checklist, ITEMS, lookback } from "./waprelim.mjs";

const STATUTE = readFileSync(new URL("./sources/wa-60-04.txt", import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ").trim();
const FLAT = flat(STATUTE);
const PAGE = readFileSync(new URL("./washington-notice-to-owner.html", import.meta.url), "utf8");
// &amp; last, so "&amp;#39;" decodes to "&#39;", not to "'".
const decode = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Dates counted by hand on a calendar.
test("the date that covers the first day: 59 days on, 9 on a new house", () => {
  const r = noticeDates({ first: "2026-04-06", today: "2026-05-01" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.sendBy, "2026-06-04");
  assert.equal(r.weekday, "Thursday");
  assert.equal(r.status.daysLeft, 34);
  assert.match(r.rule, /RCW 60\.04\.031\(1\)/);
  assert.equal(noticeDates({ project: "newHouse", first: "2026-04-06" }).sendBy, "2026-04-15");
  assert.equal(lookback("remodel"), 60);
  assert.equal(noticeDates({ first: "2026-12-15" }).sendBy, "2027-02-12");
  assert.equal(noticeDates({ first: "2028-01-15" }).sendBy, "2028-03-14"); // leap year
});

test("in time on the last day; a day later the first day falls outside", () => {
  const a = noticeDates({ first: "2026-04-06", sent: "2026-06-04" });
  assert.equal(a.onTime, true);
  assert.equal(a.covers, "all of your work on this job");
  const b = noticeDates({ first: "2026-04-06", sent: "2026-06-05" });
  assert.equal(b.onTime, false);
  assert.equal(b.coversFrom, "2026-04-07");
  assert.equal(b.lostDays, 1);
});

test("a late notice reaches back 60 days (10 on a new house)", () => {
  const r = noticeDates({ first: "2026-04-06", sent: "2026-06-20" });
  assert.equal(r.coversFrom, "2026-04-22");
  assert.equal(r.lostDays, 16);
  assert.match(r.notes.join(" "), /after 2026-04-21: 2026-04-06 to 2026-04-21 is outside the lien/);
  const h = noticeDates({ project: "newHouse", first: "2026-04-06", sent: "2026-05-01" });
  assert.equal(h.coversFrom, "2026-04-22");
  assert.equal(noticeDates({ first: "2026-04-06", sent: "2026-03-30" }).onTime, true);
});

test("lien recording: 90 days after the last day supplied", () => {
  const r = noticeDates({ first: "2026-04-06", last: "2026-09-30", today: "2026-10-01" });
  assert.equal(r.recordBy, "2026-12-29");
  assert.equal(r.recordWeekday, "Tuesday");
  assert.match(r.notes.join(" "), /14 days of recording.*eight calendar months/);
  assert.equal(noticeDates({ first: "2026-04-06" }).recordBy, undefined);
});

test("remodel: first-tier subs send it, and the note says why to send early", () => {
  assert.equal(whoSends("commercial", "firstTier").needed, false);
  assert.equal(whoSends("newHouse", "firstTier").needed, false);
  assert.equal(whoSends("remodel", "firstTier").needed, true);
  assert.match(whoSends("remodel", "firstTier").why, /\(3\)\(b\)/);
  for (const p of ["commercial", "newHouse", "remodel"]) {
    assert.equal(whoSends(p, "direct").needed, false, p);
    assert.equal(whoSends(p, "laborer").needed, false, p);
    assert.equal(whoSends(p, "lower").needed, true, p);
    assert.equal(whoSends(p, "supplier").needed, true, p);
  }
  assert.match(noticeDates({ project: "remodel", first: "2026-04-06" }).notes.join(" "), /not yet paid|still owes/);
});

test("bad input is named, never guessed", () => {
  assert.match(noticeDates({ first: "" }).errors[0], /first day/);
  assert.match(noticeDates({ first: "2026-02-30" }).errors[0], /first day/);
  assert.match(noticeDates({ first: "2026-04-06", sent: "6/1/2026" }).errors[0], /sent/);
  assert.match(noticeDates({ project: "barn", first: "2026-04-06" }).errors[0], /kind of job/);
  assert.match(noticeDates({ first: "2026-04-06", last: "2026-04-01" }).errors[0], /before the first/);
});

test("the checklist has every blank of the statutory form, and each blank is in it", () => {
  const empty = checklist({});
  assert.equal(empty.missing.length, ITEMS.length);
  const form = FLAT.slice(FLAT.indexOf("NOTICE TO OWNER IMPORTANT"), FLAT.indexOf("IMPORTANT INFORMATION ON REVERSE SIDE"));
  for (const [, , word] of ITEMS) assert.ok(form.includes(word), word);
  const full = checklist(Object.fromEntries(ITEMS.map(([k]) => [k, "x"])));
  assert.deepEqual(full.missing, []);
});

test("the lien rule matches PayApps' Washington entry", () => {
  const src = readFileSync(new URL("../payapps/apps/payapps/src/shared/lien-deadline.ts", import.meta.url), "utf8");
  const wa = src.slice(src.indexOf("  WA: {"), src.indexOf("};", src.indexOf("  WA: {")));
  assert.match(wa, /type: "days_after_last", days: 90/);
  assert.match(wa, /§ 60\.04\.091/);
});

test("every quoted phrase on the page is in the statute", () => {
  const quotes = [...PAGE.matchAll(/“([^”]+)”/g)].map((m) => decode(m[1]));
  assert.ok(quotes.length >= 12, `found ${quotes.length} quotes`);
  for (const q of quotes) assert.ok(!q.includes("<"), `keep markup outside the quote marks: "${q}"`);
  for (const q of quotes) assert.ok(FLAT.includes(flat(q)), `not in the statute: "${q}"`);
});

test("the snapshot has every section the page links, read on the date the page gives", () => {
  for (const s of ["60.04.031", "60.04.091", "60.04.141"]) {
    assert.ok(STATUTE.includes(`cite=${s}`), s);
    assert.match(PAGE, new RegExp(`href="https://app\\.leg\\.wa\\.gov/RCW/default\\.aspx\\?cite=${escapeRe(s)}"`), s);
  }
  assert.match(PAGE, /read <strong>2026-11-28<\/strong>/);
  for (const id of ["project", "role", "first", "sent", "last", "today"]) assert.match(PAGE, new RegExp(`<label for="${id}">`), id);
  for (const [k] of ITEMS) assert.match(PAGE, new RegExp(`id="f-${k}"`), k);
});
