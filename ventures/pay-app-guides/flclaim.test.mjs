import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claimDates, draftClaim, longDate, money, FORM, WARNING } from "./flclaim.mjs";

const SRC = readFileSync(new URL("./sources/fl-713-08.txt", import.meta.url), "utf8");
const statuteLines = SRC.split("\n").filter((l) => !l.startsWith("#"));
const flatS = statuteLines.join(" ").replace(/\s+/g, " ");
const PAGE = readFileSync(new URL("./florida-claim-of-lien.html", import.meta.url), "utf8");
const MOD = readFileSync(new URL("./flclaim.mjs", import.meta.url), "utf8");

// Dates counted by hand on a calendar.
test("90 calendar days after the last day, not moved for a weekend", () => {
  const r = claimDates({ last: "2026-09-30", today: "2026-10-15" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.recordBy, "2026-12-29"); // Oct 31 + Nov 30 + Dec 29 = 90
  assert.equal(r.status.daysLeft, 75);
  assert.equal(r.status.state, "open");
  assert.equal(claimDates({ last: "2027-12-15" }).recordBy, "2028-03-14"); // across a leap day
  assert.equal(claimDates({ last: "2026-04-04" }).recordBy, "2026-07-03");
  assert.equal(claimDates({ last: "2026-01-02", today: "2026-04-02" }).status.state, "today");
});

test("terminated contract: 90 days from whichever comes first", () => {
  const early = claimDates({ last: "2026-09-30", terminated: "2026-08-14" });
  assert.equal(early.recordBy, "2026-11-12");
  assert.match(early.because, /terminated/);
  assert.match(early.notes.join(" "), /whichever occurs first/);
  // Termination after the last day of furnishing changes nothing.
  const later = claimDates({ last: "2026-09-30", terminated: "2026-10-20" });
  assert.equal(later.recordBy, "2026-12-29");
  assert.match(later.because, /last day of furnishing/);
});

test("recorded on time, served within 15 days", () => {
  const r = claimDates({ last: "2026-09-30", recorded: "2026-12-01", served: "2026-12-16" });
  assert.equal(r.recordedOnTime, true);
  assert.equal(r.serveBy, "2026-12-16");
  assert.equal(r.servedOnTime, true);
  assert.equal(r.servedHow, "15 day(s) after recording");
});

test("served before recording is allowed", () => {
  const r = claimDates({ last: "2026-09-30", recorded: "2026-12-01", served: "2026-11-25" });
  assert.equal(r.servedOnTime, true);
  assert.equal(r.servedHow, "before recording");
  const notYet = claimDates({ last: "2026-09-30", served: "2026-11-25" });
  assert.equal(notYet.servedOnTime, true);
  assert.match(notYet.notes.join(" "), /before recording or within 15 days/);
});

test("late recording and late service are said plainly", () => {
  const r = claimDates({ last: "2026-09-30", recorded: "2026-12-31", served: "2027-01-20" });
  assert.equal(r.recordedOnTime, false);
  assert.match(r.notes.join(" "), /2 day\(s\) after the last day/);
  assert.equal(r.serveBy, "2027-01-15");
  assert.equal(r.servedOnTime, false);
  assert.match(r.notes.join(" "), /voidable/);
});

test("open service deadline counts down from recording", () => {
  const r = claimDates({ last: "2026-09-30", recorded: "2026-12-01", today: "2026-12-10" });
  assert.equal(r.serveStatus.daysLeft, 6);
  assert.equal(r.serveStatus.state, "soon");
});

test("bad dates are refused", () => {
  assert.equal(claimDates({}).errors.length, 1);
  assert.equal(claimDates({ last: "2026-02-30" }).errors.length, 1);
  assert.equal(claimDates({ last: "0026-02-03" }).errors.length, 1);
  assert.equal(claimDates({ last: "2026-09-30", recorded: "12/1/2026" }).errors.length, 1);
});

test("the blank draft is § 713.08(3)'s form, line for line, warning first", () => {
  const start = statuteLines.indexOf("WARNING!");
  const end = statuteLines.findIndex((l) => l.startsWith("Type of Identification Produced"));
  assert.ok(start > 0 && end > start);
  const d = draftClaim({});
  assert.deepEqual(d.lines, statuteLines.slice(start, end + 1));
  assert.equal(d.lines[0], WARNING[0]);
  assert.equal(FORM.length, end - start + 1);
});

test("a filled draft keeps every statutory word around the blanks", () => {
  const d = draftClaim({
    notaryState: "Florida", notaryCounty: "Hillsborough", affiant: "Maria Lopez, President", lienorName: "Ridge Drywall LLC",
    lienorAddress: "800 Industrial Way, Tampa, FL 33619", contractedWith: "Coastline Interiors Inc.",
    work: "metal stud framing and drywall, labor and materials", county: "Hillsborough",
    legal: "Lot 4, Block 2, Harbour Island Unit 3, Plat Book 50, Page 12", owner: "Gulf Point Holdings LLC",
    total: "$186,400", unpaid: "48250.5", first: "2026-03-02", last: "2026-09-30",
    ntoDate: "2026-04-01", ntoHow: "certified mail", gcDate: "2026-04-01", gcHow: "certified mail",
    subName: "Coastline Interiors Inc.", subDate: "2026-04-01", subHow: "certified mail.",
  });
  assert.deepEqual(d.missing, []);
  assert.deepEqual(d.problems, []);
  const body = d.lines.find((l) => l.startsWith("owned by"));
  assert.equal(body, "owned by Gulf Point Holdings LLC of a total value of $186,400.00, of which there remains unpaid $48,250.50, and furnished the first of the items on March 2, 2026, and the last of the items on September 30, 2026; and (if the lien is claimed by one not in privity with the owner) that the lienor served her or his notice to owner on April 1, 2026, by certified mail; and (if required) that the lienor served copies of the notice on the contractor on April 1, 2026, by certified mail and on the subcontractor, Coastline Interiors Inc., on April 1, 2026, by certified mail.");
  const before = d.lines.find((l) => l.startsWith("Before me"));
  assert.match(before, /appeared Maria Lopez, President, who was duly sworn/);
  assert.match(before, /\(the agent of the lienor herein Ridge Drywall LLC\), whose address is 800 Industrial Way/);
  assert.match(before, /a contract with Coastline Interiors Inc\., lienor furnished/);
  assert.match(before, /in Hillsborough County, Florida:$/);
  assert.equal(d.lines.at(-5), "Sworn to (or affirmed) and subscribed before me this ____ day of ____, (year) , by Maria Lopez, President.");
});

test("the draft checks amounts and dates", () => {
  assert.match(draftClaim({ total: "ten", unpaid: "5" }).problems.join(" "), /not an amount/);
  assert.match(draftClaim({ total: "100", unpaid: "200" }).problems.join(" "), /more than the total/);
  assert.match(draftClaim({ total: "100", unpaid: "0" }).problems.join(" "), /more than zero/);
  assert.match(draftClaim({ first: "2026-05-01", last: "2026-04-01" }).problems.join(" "), /before the first/);
  assert.ok(draftClaim({}).missing.includes("legal description"));
});

test("helpers", () => {
  assert.equal(longDate("2026-03-02"), "March 2, 2026");
  assert.equal(longDate("early March"), "early March");
  assert.equal(money("$1,234.5"), "1,234.50");
  assert.equal(money("1234567"), "1,234,567.00");
  assert.equal(money("1.234"), null);
});

// Every phrase in curly quotes on the page or in the module is the statute's own words.
test("every quoted phrase is in the § 713.08 snapshot", () => {
  const text = (PAGE + MOD).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  const quotes = [...text.matchAll(/“([^”]+)”/g)].map((m) => m[1].replace(/[.,]$/, "")).filter((q) => q.length > 12);
  assert.ok(quotes.length >= 8, `found ${quotes.length} quotes`);
  for (const q of quotes) assert.ok(flatS.toLowerCase().includes(q.replace(/…/g, "").toLowerCase()), `not in the snapshot: ${q}`);
});
