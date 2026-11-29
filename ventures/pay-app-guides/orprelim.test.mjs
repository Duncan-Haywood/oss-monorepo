import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noticeDates, whoSends, checklist, ITEMS, oregonHolidays, isBusinessDay, businessDaysBefore, parseDate } from "./orprelim.mjs";

const STATUTE = readFileSync(new URL("./sources/or-87.txt", import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ").trim();
const FLAT = flat(STATUTE);
const PAGE = readFileSync(new URL("./oregon-notice-of-right-to-lien.html", import.meta.url), "utf8");
// &amp; last, so "&amp;#39;" decodes to "&#39;", not to "'".
const decode = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");

test("ORS 187.010 holidays, with the Saturday and Sunday moves", () => {
  // 2026: July 4 is a Saturday (kept Friday July 3). 2027: July 4 a Sunday (Monday July 5),
  // Christmas a Saturday (Friday Dec 24), and New Year's 2028 a Saturday (Friday Dec 31, 2027).
  assert.deepEqual([...oregonHolidays(2026)].sort(), ["2026-01-01", "2026-01-19", "2026-02-16", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-11", "2026-11-26", "2026-12-25"]);
  const y27 = oregonHolidays(2027);
  for (const d of ["2027-07-05", "2027-12-24", "2027-12-31", "2027-06-18", "2027-01-18", "2027-11-25"]) assert.ok(y27.has(d), d);
  assert.ok(!y27.has("2027-07-04"));
  assert.equal(isBusinessDay(parseDate("2026-10-12")), true); // Columbus Day is not an Oregon holiday
  assert.equal(isBusinessDay(parseDate("2026-11-27")), true); // nor is the Friday after Thanksgiving
  assert.equal(isBusinessDay(parseDate("2026-11-26")), false);
});

// Dates counted by hand on a calendar.
test("mail by the seventh business day after the first", () => {
  const r = noticeDates({ first: "2026-04-06", today: "2026-04-08" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.sendBy, "2026-04-15");
  assert.equal(r.weekday, "Wednesday");
  assert.equal(r.status.daysLeft, 7);
  // Thanksgiving week: Nov 26 skipped.
  const t = noticeDates({ first: "2026-11-20" });
  assert.equal(t.sendBy, "2026-12-02");
  assert.match(t.notes.join(" "), /2026-11-26/);
  // Starting on a Saturday: the business days start Monday.
  assert.equal(noticeDates({ first: "2026-04-11" }).sendBy, "2026-04-21");
  // Over Christmas and New Year's 2027 (Dec 24 and 31 are the Friday holidays).
  assert.equal(noticeDates({ first: "2027-12-20" }).sendBy, "2027-12-30");
  assert.equal(noticeDates({ first: "2027-12-21" }).sendBy, "2028-01-03");
});

test("the cut-off is eight business days back; the eighth day misses the first", () => {
  assert.equal(businessDaysBefore(parseDate("2026-04-16"), 8), parseDate("2026-04-06"));
  const a = noticeDates({ first: "2026-04-06", sent: "2026-04-15" });
  assert.equal(a.onTime, true);
  assert.equal(a.cutoff, "2026-04-03");
  const b = noticeDates({ first: "2026-04-06", sent: "2026-04-16" });
  assert.equal(b.onTime, false);
  assert.equal(b.cutoff, "2026-04-06");
  assert.equal(b.lostDays, 1);
  const late = noticeDates({ first: "2026-04-06", sent: "2026-05-01" });
  assert.equal(late.cutoff, "2026-04-21");
  assert.equal(late.covers, "only what you supplied after 2026-04-21");
  assert.equal(late.lostDays, 16);
});

test("claim of lien: 75 days after the earlier of your last day and completion", () => {
  const a = noticeDates({ first: "2026-04-06", last: "2026-09-30" });
  assert.equal(a.recordBy, "2026-12-14");
  assert.match(a.recordRule, /if construction is completed sooner/);
  const b = noticeDates({ first: "2026-04-06", last: "2026-09-30", completed: "2026-09-15" });
  assert.equal(b.recordBy, "2026-11-29");
  assert.match(b.recordRule, /after completion of construction, earlier/);
  const c = noticeDates({ first: "2026-04-06", last: "2026-09-30", completed: "2026-10-20" });
  assert.equal(c.recordBy, "2026-12-14");
  assert.match(c.notes.join(" "), /20 days of filing.*120 days/);
});

test("who sends: the commercial exception spares labor, labor and material, and rented equipment", () => {
  assert.equal(whoSends("commercial", "supplier").needed, true);
  for (const role of ["laborMaterial", "labor", "equipment"]) {
    assert.equal(whoSends("commercial", role).needed, false, role);
    assert.equal(whoSends("residential", role).needed, true, role);
  }
  assert.equal(whoSends("residential", "supplier").needed, true);
  assert.equal(whoSends("residential", "direct").needed, false);
  assert.equal(whoSends("commercial", "direct").needed, false);
  assert.match(whoSends("commercial", "supplier").why, /87\.021\(4\)/);
});

test("bad input is named, never guessed", () => {
  assert.match(noticeDates({ first: "" }).errors[0], /first day/);
  assert.match(noticeDates({ first: "2026-04-31" }).errors[0], /first day/);
  assert.match(noticeDates({ first: "2026-04-06", completed: "soon" }).errors[0], /completion/);
  assert.match(noticeDates({ first: "2026-04-06", last: "2026-04-01" }).errors[0], /before the first/);
});

test("the checklist has every blank of the ORS 87.023 form, and each blank is in it", () => {
  const empty = checklist({});
  assert.equal(empty.missing.length, ITEMS.length);
  const form = FLAT.slice(FLAT.indexOf("87.023 Notice of right to lien"), FLAT.indexOf("IMPORTANT INFORMATION FOR YOUR PROTECTION"));
  for (const [, , word] of ITEMS) assert.ok(form.includes(word), word);
  assert.deepEqual(checklist(Object.fromEntries(ITEMS.map(([k]) => [k, "x"]))).missing, []);
});

test("the lien rule matches PayApps' Oregon entry", () => {
  const src = readFileSync(new URL("../payapps/apps/payapps/src/shared/lien-deadline.ts", import.meta.url), "utf8");
  const or = src.slice(src.indexOf("  OR: {"), src.indexOf("  },\n", src.indexOf("  OR: {")));
  assert.match(or, /type: "earlier_of_completion"/);
  assert.match(or, /days: 75/);
  assert.match(or, /completionDays: 75/);
});

test("every quoted phrase on the page is in the statute", () => {
  const quotes = [...PAGE.matchAll(/“([^”]+)”/g)].map((m) => decode(m[1]));
  assert.ok(quotes.length >= 12, `found ${quotes.length} quotes`);
  for (const q of quotes) assert.ok(!q.includes("<"), `keep markup outside the quote marks: "${q}"`);
  for (const q of quotes) assert.ok(FLAT.includes(flat(q)), `not in the statute: "${q}"`);
});

test("the snapshot has every section the page cites, read on the date the page gives", () => {
  for (const s of ["87.010", "87.018", "87.021", "87.023", "87.035", "87.036", "87.039", "87.055", "187.010"]) assert.ok(STATUTE.includes(`(ORS ${s}`), s);
  assert.match(PAGE, /href="https:\/\/www\.oregonlegislature\.gov\/bills_laws\/ors\/ors087\.html"/);
  assert.match(PAGE, /href="https:\/\/www\.oregonlegislature\.gov\/bills_laws\/ors\/ors187\.html"/);
  assert.match(PAGE, /read <strong>2026-11-28<\/strong>/);
  for (const id of ["project", "role", "first", "sent", "last", "completed", "today"]) assert.match(PAGE, new RegExp(`<label for="${id}">`), id);
  for (const [k] of ITEMS) assert.match(PAGE, new RegExp(`id="f-${k}"`), k);
});
