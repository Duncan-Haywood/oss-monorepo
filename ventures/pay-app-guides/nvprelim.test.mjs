import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noticeDates, whoSends, draft, ITEMS } from "./nvprelim.mjs";

const STATUTE = readFileSync(new URL("./sources/nv-108.txt", import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ").replace(/ ([,.;])/g, "$1").trim();
const FLAT = flat(STATUTE);
const PAGE = readFileSync(new URL("./nevada-notice-of-right-to-lien.html", import.meta.url), "utf8");
// &amp; last, so "&amp;#39;" decodes to "&#39;", not to "'".
const decode = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");

// Dates counted by hand on a calendar.
test("deliver within 31 days of the first day", () => {
  const r = noticeDates({ first: "2026-11-02", today: "2026-11-20" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.sendBy, "2026-12-03"); // Nov 2 + 31: Nov has 30 days, so Dec 3
  assert.equal(r.weekday, "Thursday");
  assert.equal(r.status.daysLeft, 13);
  assert.equal(noticeDates({ first: "2027-01-31" }).sendBy, "2027-03-03"); // February 2027 has 28 days
  assert.equal(noticeDates({ first: "2028-01-31" }).sendBy, "2028-03-02"); // 2028 is a leap year
});

test("a notice reaches back 31 days; the 32nd day misses the first", () => {
  const a = noticeDates({ first: "2026-11-02", sent: "2026-12-03" });
  assert.equal(a.onTime, true);
  assert.equal(a.covers, "all of your work on this job");
  const b = noticeDates({ first: "2026-11-02", sent: "2026-12-04" });
  assert.equal(b.onTime, false);
  assert.equal(b.coversFrom, "2026-11-03");
  assert.equal(b.lostDays, 1);
  const late = noticeDates({ first: "2026-11-02", sent: "2026-12-08" });
  assert.equal(late.coversFrom, "2026-11-07");
  assert.equal(late.covers, "only what you supplied from 2026-11-07 on");
  assert.equal(late.lostDays, 5);
  assert.match(late.notes[0], /2026-11-02 to 2026-11-06 is outside the lien/);
});

test("notice of lien: 90 days after the later of your last day and completion", () => {
  const a = noticeDates({ first: "2026-04-06", last: "2026-09-30" });
  assert.equal(a.recordBy, "2026-12-29");
  assert.match(a.recordRule, /completed later, the 90 days run from completion/);
  // Completion after your last day moves it later.
  const b = noticeDates({ first: "2026-04-06", last: "2026-09-30", completed: "2026-10-20" });
  assert.equal(b.recordBy, "2027-01-18");
  assert.match(b.recordRule, /after completion/);
  // A completion date before your last day does not shorten it (latest of the two).
  assert.equal(noticeDates({ first: "2026-04-06", last: "2026-09-30", completed: "2026-09-15" }).recordBy, "2026-12-29");
  assert.match(b.notes.join(" "), /30 days after recording.*6 months after recording/);
});

test("a recorded notice of completion can bring it to 40 days", () => {
  const a = noticeDates({ first: "2026-04-06", last: "2026-09-30", completed: "2026-10-20", noc: "2026-10-27" });
  assert.equal(a.recordBy, "2026-12-06");
  assert.match(a.recordRule, /40 days after the notice of completion.*earlier of the two/);
  // A notice of completion recorded late enough leaves the 90 days in force.
  assert.equal(noticeDates({ first: "2026-04-06", last: "2026-09-30", noc: "2026-12-01" }).recordBy, "2026-12-29");
});

test("residential: the 15-day notice of intent by the unextended date, recording 15 days later at most", () => {
  const r = noticeDates({ project: "residential", first: "2026-04-06", last: "2026-09-30" });
  assert.equal(r.intentBy, "2026-12-29");
  assert.equal(r.recordLatest, "2027-01-13");
  assert.match(r.notes.join(" "), /owner and the prime contractor/);
  assert.equal(noticeDates({ project: "nonresidential", first: "2026-04-06", last: "2026-09-30" }).intentBy, undefined);
  // Laborers are excepted from the notice of intent (NRS 108.226(6)).
  assert.equal(noticeDates({ project: "residential", role: "labor", first: "2026-04-06", last: "2026-09-30" }).intentBy, undefined);
});

test("who sends: everyone but labor only and those who contract with the owner", () => {
  for (const role of ["sub", "supplier", "equipment"]) assert.equal(whoSends(role).needed, true, role);
  assert.equal(whoSends("labor").needed, false);
  assert.equal(whoSends("direct").needed, false);
  assert.equal(noticeDates({ role: "direct", first: "2026-04-06" }).sendBy, undefined);
  for (const role of ["sub", "labor", "direct"]) for (const q of [...whoSends(role).why.matchAll(/“([^”]+)”/g)].map((m) => m[1])) assert.ok(FLAT.includes(flat(q)), q);
});

test("bad input is named, never guessed", () => {
  assert.match(noticeDates({ first: "" }).errors[0], /first day/);
  assert.match(noticeDates({ first: "2026-02-30" }).errors[0], /first day/);
  assert.match(noticeDates({ first: "2026-04-06", noc: "soon" }).errors[0], /notice of completion/);
  assert.match(noticeDates({ first: "2026-04-06", last: "2026-04-01" }).errors[0], /before the first/);
});

test("the draft is the NRS 108.245(1) form, word for word around the blanks", () => {
  const form = FLAT.slice(FLAT.indexOf("NOTICE OF RIGHT TO LIEN To:"), FLAT.indexOf("A subcontractor or equipment or material supplier who gives"));
  for (const [, , word] of ITEMS) assert.ok(form.includes(word), word);
  const d = draft({});
  assert.equal(d.missing.length, ITEMS.length);
  for (const line of d.text.split("\n").filter((x) => x && !x.includes("____") && !x.startsWith("(Claimant)") && !x.startsWith("To:"))) assert.ok(form.includes(flat(line)), line);
  const full = draft(Object.fromEntries(ITEMS.map(([k]) => [k, "x"])));
  assert.deepEqual(full.missing, []);
  assert.match(full.text, /for improvement of property identified as x under contract with x\./);
});

test("the lien rule matches PayApps' Nevada entry", () => {
  const src = readFileSync(new URL("../payapps/apps/payapps/src/shared/lien-deadline.ts", import.meta.url), "utf8");
  const nv = src.slice(src.indexOf("  NV: {"), src.indexOf("  },\n", src.indexOf("  NV: {")));
  assert.match(nv, /completionDays: 90/);
  assert.match(nv, /nocDays: 40/);
  assert.match(nv, /latestOfOwn: true/);
});

test("every quoted phrase on the page is in the statute", () => {
  const quotes = [...PAGE.matchAll(/“([^”]+)”/g)].map((m) => decode(m[1]));
  assert.ok(quotes.length >= 15, `found ${quotes.length} quotes`);
  for (const q of quotes) assert.ok(!q.includes("<"), `keep markup outside the quote marks: "${q}"`);
  for (const q of quotes) assert.ok(FLAT.includes(flat(q)), `not in the statute: "${q}"`);
});

test("the snapshot has every section the page cites, read on the date the page gives", () => {
  for (const s of ["108.2214", "108.22116", "108.22148", "108.226", "108.227", "108.228", "108.233", "108.245"]) assert.ok(STATUTE.includes(`(NRS ${s})`), s);
  assert.match(PAGE, /href="https:\/\/www\.leg\.state\.nv\.us\/NRS\/NRS-108\.html"/);
  assert.match(PAGE, /read <strong>2026-12-01<\/strong>/);
  for (const id of ["project", "role", "first", "sent", "last", "completed", "noc", "today"]) assert.match(PAGE, new RegExp(`<label for="${id}">`), id);
  for (const [k] of ITEMS) assert.match(PAGE, new RegExp(`id="f-${k}"`), k);
});
