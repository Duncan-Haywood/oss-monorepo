import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { importCounterCsv } from "../counter-csv.js";

const fixture = readFileSync(new URL("../../fixtures/sample-counter-export.csv", import.meta.url), "utf8");
const entries = (events: { metric: string; value: number }[]): number =>
  events.filter((e) => e.metric === "entry").reduce((sum, e) => sum + e.value, 0);

test("an Italian semicolon export (Data;Ora;Ingressi;Uscite, dd/mm/yyyy, hour ranges) imports every interval", () => {
  const { events, issues } = importCounterCsv(fixture, "store-1", { dateOrder: "dmy" });
  assert.deepEqual(issues, []);
  assert.equal(events.length, 12); // 6 rows, entry + exit each
  assert.equal(entries(events), 30); // 0+7+9+4+6+4, summed by hand from the fixture
  const first = events[0]!;
  // 19 August is CEST (UTC+2): 09:00-10:00 Rome is 07:00-08:00Z.
  assert.equal(first.bucket_start, "2026-08-19T07:00:00.000Z");
  assert.equal(first.bucket_end, "2026-08-19T08:00:00.000Z");
  assert.equal(first.source, "door_counter");
  assert.equal(first.zone_id, "door_main");
  assert.notEqual(first.metadata?.model, "stub"); // real counts, not synthetic
});

test("a slash date is refused without a date order, since 03/04 means different days in Italy and the US", () => {
  const { events, issues } = importCounterCsv(fixture, "store-1");
  assert.equal(events.length, 0);
  assert.equal(issues.length, 6);
  assert.match(issues[0]!.reason, /--date-order/);
});

test("month/day/year is read when asked for", () => {
  const csv = "Date,Time,In,Out\n03/04/2026,10:00,5,4\n";
  const [entry] = importCounterCsv(csv, "s", { dateOrder: "mdy", timeZone: "America/New_York" }).events;
  // 4 March 2026 is EST (UTC-5).
  assert.equal(entry!.bucket_start, "2026-03-04T15:00:00.000Z");
  const [dmy] = importCounterCsv(csv, "s", { dateOrder: "dmy", timeZone: "America/New_York" }).events;
  // 3 April 2026 is EDT (UTC-4).
  assert.equal(dmy!.bucket_start, "2026-04-03T14:00:00.000Z");
});

test("one date-time column with no end takes the interval length; offsets are honoured", () => {
  const csv = "timestamp,entries\n2026-08-19 10:00,3\n2026-08-19T10:15:00Z,2\n";
  const { events, issues } = importCounterCsv(csv, "s", { intervalMinutes: 15 });
  assert.deepEqual(issues, []);
  assert.equal(events.length, 2); // no out column, so no exit events
  assert.equal(events[0]!.bucket_start, "2026-08-19T08:00:00.000Z");
  assert.equal(events[0]!.bucket_end, "2026-08-19T08:15:00.000Z");
  assert.equal(events[1]!.bucket_start, "2026-08-19T10:15:00.000Z");
});

test("an end column and a 24:00 range end are read", () => {
  const a = importCounterCsv("start,end,in\n2026-08-19 10:00,10:30,4\n", "s").events[0]!;
  assert.equal(a.bucket_end, "2026-08-19T08:30:00.000Z");
  const b = importCounterCsv("date,hour,in\n2026-08-19,23:00-24:00,1\n", "s").events[0]!;
  assert.equal(b.bucket_start, "2026-08-19T21:00:00.000Z");
  assert.equal(b.bucket_end, "2026-08-19T22:00:00.000Z");
});

test("a count that is not a whole number is refused, not misread (1.234 is not 1234 people)", () => {
  const { events, issues } = importCounterCsv("date,time,in\n2026-08-19,10:00,1.234\n2026-08-19,11:00,-2\n", "s");
  assert.equal(events.length, 0);
  assert.equal(issues.length, 2);
  assert.match(issues[0]!.reason, /whole number/);
});

test("a blank entries cell is refused rather than read as zero", () => {
  const { events, issues } = importCounterCsv("date,time,in,out\n2026-08-19,10:00,,3\n", "s");
  assert.equal(events.length, 0);
  assert.match(issues[0]!.reason, /blank/);
});

test("a header with no entries column says what it found", () => {
  const { events, issues } = importCounterCsv("date,time,footfall\n2026-08-19,10:00,4\n", "s");
  assert.equal(events.length, 0);
  assert.equal(issues.length, 1);
  assert.match(issues[0]!.reason, /in\/entries column; found: date, time, footfall/);
});

test("re-importing the same export gives the same ids, so the database replaces instead of double-counting", () => {
  const first = importCounterCsv(fixture, "store-1", { dateOrder: "dmy" }).events.map((e) => e.event_id);
  const second = importCounterCsv(fixture, "store-1", { dateOrder: "dmy" }).events.map((e) => e.event_id);
  assert.deepEqual(first, second);
  assert.equal(new Set(first).size, first.length);
  assert.match(first[0]!, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("two doors in the same hour are two counts; the same door twice is a duplicate", () => {
  const csv = "date,time,door,in\n2026-08-19,10:00,front,3\n2026-08-19,10:00,side,2\n2026-08-19,10:00,front,3\n";
  const { events, issues } = importCounterCsv(csv, "s");
  assert.equal(entries(events), 5);
  assert.equal(issues.length, 1);
  assert.match(issues[0]!.reason, /row 2/);
});

test("the repeated 02:00 on the autumn clock change is flagged, not silently summed into one hour", () => {
  // Rome, 25 October 2026: 02:00-03:00 happens twice. A counter that exports by
  // wall time writes two 02:00 rows; both read as the first one.
  const csv = "date,time,in\n2026-10-25,01:00,1\n2026-10-25,02:00,2\n2026-10-25,02:00,3\n2026-10-25,03:00,4\n";
  const { events, issues } = importCounterCsv(csv, "s");
  assert.equal(events.length, 3);
  assert.equal(events[1]!.bucket_start, "2026-10-25T00:00:00.000Z");
  assert.equal(issues.length, 1);
});

test("an interval that ends before it starts is refused", () => {
  const { issues } = importCounterCsv("start,end,in\n2026-08-19 10:00,09:00,4\n", "s");
  assert.match(issues[0]!.reason, /before it starts/);
});
