// The reseller tax calendar: its dates against the rules already in this repository (the app's own
// due-date code and the 1099-K checker's furnish date), the page against the events, and the .ics download.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH } from "../src/content.mjs";
import {
  CALENDAR_YEAR,
  estimatedDueDates,
  extendedDueDate,
  fileAndPayDate,
  form1099kDate,
  ICS_FILE,
  resellerCalendar,
  returnDueDate,
  toIcs,
} from "../src/tax-calendar.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/reseller-tax-calendar");
const html = () => read(fileFor(page().path));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-calendar-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the calendar's dates", () => {
  test("the 1040-ES dates are the app's own, 2026 to 2035", async () => {
    // The app's TypeScript, loaded by Node's type stripping (as the quarterly page's test does).
    const app = await import("../../seller-books/src/shared/due-dates.ts");
    for (let y = 2026; y <= 2035; y++)
      assert.deepEqual(estimatedDueDates(y), app.estimatedDueDates(y), `${y}`);
  });

  test("January 31 dates move past a weekend only (no DC holiday falls on one)", () => {
    // Checked against a calendar: Jan 31 is a Sunday in 2027, a Saturday in 2032 and 2037.
    assert.equal(form1099kDate(2026), "2027-02-01");
    assert.equal(form1099kDate(2027), "2028-01-31");
    assert.equal(form1099kDate(2031), "2032-02-02");
    assert.equal(fileAndPayDate(2036), "2037-02-02");
    for (let y = 2026; y <= 2040; y++) {
      const d = new Date(`${form1099kDate(y)}T00:00:00Z`);
      assert.ok(d.getUTCDay() >= 1 && d.getUTCDay() <= 5, `${y}: a weekday`);
      assert.ok(
        form1099kDate(y) >= `${y + 1}-01-31` && form1099kDate(y) <= `${y + 1}-02-02`,
        `${y}`,
      );
      assert.equal(fileAndPayDate(y), form1099kDate(y));
    }
  });

  test("the dates the page states, checked by hand against a calendar", () => {
    assert.deepEqual(estimatedDueDates(2027), [
      "2027-04-15",
      "2027-06-15",
      "2027-09-15",
      "2028-01-18",
    ]);
    // Jan 15, 2028 is a Saturday; Monday the 17th is the third Monday of January (King Day).
    assert.equal(new Date("2028-01-15T00:00:00Z").getUTCDay(), 6);
    assert.equal(new Date("2028-01-17T00:00:00Z").getUTCDay(), 1);
    assert.equal(form1099kDate(2026), "2027-02-01"); // Jan 31, 2027 is a Sunday
    assert.equal(new Date("2027-01-31T00:00:00Z").getUTCDay(), 0);
    assert.equal(returnDueDate(2026), "2027-04-15");
    assert.equal(extendedDueDate(2026), "2027-10-15");
    // Emancipation Day observed on Friday April 15 (the 16th a Saturday) moves the return: 2022's was the 18th.
    assert.equal(returnDueDate(2021), "2022-04-18");
    // 2023: April 15 a Saturday, Emancipation Day Monday the 17th, so Tuesday the 18th.
    assert.equal(returnDueDate(2022), "2023-04-18");
  });

  test("the window runs from December 31 to the end of January two years on, in date order", () => {
    const ev = resellerCalendar(CALENDAR_YEAR);
    assert.equal(ev[0].date, `${CALENDAR_YEAR}-12-31`);
    assert.equal(ev.at(-1).date, form1099kDate(CALENDAR_YEAR + 1));
    assert.deepEqual(
      ev.map((e) => e.date),
      [...ev.map((e) => e.date)].sort(),
    );
    assert.deepEqual(
      ev.map((e) => e.date),
      [
        "2026-12-31",
        "2027-01-15",
        "2027-02-01",
        "2027-04-15",
        "2027-04-15",
        "2027-06-15",
        "2027-09-15",
        "2027-10-15",
        "2027-12-31",
        "2028-01-18",
        "2028-01-31",
      ],
    );
    const moved = ev.filter((e) => e.moved).map((e) => [e.moved, e.date]);
    assert.deepEqual(moved, [
      ["2027-01-31", "2027-02-01"],
      ["2028-01-15", "2028-01-18"],
    ]);
    for (const e of ev) assert.ok(e.guide, `${e.title} links to its guide`);
  });
});

describe("the reseller tax calendar page", () => {
  test("lists every event, links each guide, and the download", () => {
    const h = html();
    const ev = resellerCalendar(CALENDAR_YEAR);
    assert.equal((h.match(/<tr><th scope="row">/g) ?? []).length, ev.length);
    for (const e of ev) {
      assert.ok(h.includes(e.title.replace(/'/g, "&#39;")), e.title);
      assert.ok(h.includes(`href="${BASE_PATH}${e.guide}"`), e.guide);
    }
    assert.ok(h.includes(`href="${BASE_PATH}/${ICS_FILE}" download`));
    assert.ok(h.includes("moved from Jan 15, 2028"));
    assert.ok(page().text.includes("2028-01-18 (moved from 2028-01-15)"));
  });

  test("linked from the quarterly page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-tax-calendar"`;
    assert.ok(read(fileFor("/quarterly-estimated-tax")).includes(link));
    assert.ok(read("index.html").includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-tax-calendar)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-tax-calendar<`));
  });
});

describe("the .ics download", () => {
  test("is written by the build with one event per date", () => {
    const ics = read(ICS_FILE);
    const ev = resellerCalendar(CALENDAR_YEAR);
    assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
    assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
    assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, ev.length);
    for (const e of ev) assert.ok(ics.includes(`DTSTART;VALUE=DATE:${e.date.replace(/-/g, "")}`));
  });

  test("follows RFC 5545: CRLF only, lines at most 75 octets, unique UIDs, all-day events a day long", () => {
    const ics = toIcs(resellerCalendar(CALENDAR_YEAR), {
      name: "Test, with; specials",
      siteUrl: "https://x.test",
    });
    assert.ok(!/[^\r]\n/.test(ics), "every line ends CRLF");
    const enc = new TextEncoder();
    for (const line of ics.split("\r\n")) assert.ok(enc.encode(line).length <= 75, line);
    const unfolded = ics.replace(/\r\n /g, "");
    assert.ok(unfolded.includes("X-WR-CALNAME:Test\\, with\\; specials"));
    const uids = unfolded.match(/^UID:.*$/gm);
    assert.equal(new Set(uids).size, uids.length);
    assert.ok(unfolded.includes("DTSTART;VALUE=DATE:20281231") === false);
    assert.ok(unfolded.includes("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101"));
    assert.ok(unfolded.includes("DTSTART;VALUE=DATE:20280118\r\nDTEND;VALUE=DATE:20280119"));
    assert.ok(unfolded.includes("not tax advice"));
  });

  test("is the same file every build (fixed DTSTAMP)", () => {
    const a = toIcs(resellerCalendar(CALENDAR_YEAR), { name: "n", siteUrl: "https://x.test" });
    const b = toIcs(resellerCalendar(CALENDAR_YEAR), { name: "n", siteUrl: "https://x.test" });
    assert.equal(a, b);
  });
});
