import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutOpeningSchedule, openingScheduleText, openingScheduleCsv, validateOpeningSchedule } from "./openingschedule.mjs";

const plan = {
  defaultHeaderHeight: 82,
  walls: [
    { id: "N", openings: [
      { kind: "window", label: "Kitchen", offset: 10, width: 36, height: 48, header: "2x10", headerHeight: 80 },
      { kind: "door", label: "Front", offset: 60, width: 38, height: 82 } ] },
    { id: "S", openings: [
      { kind: "window", label: "Bed", offset: 20, width: 36, height: 48, header: "2x10", headerHeight: 80 },
      { kind: "window", label: "Bath", offset: 90, width: 24, height: 36 },
      { kind: "door", label: "Back", offset: 50, width: 38, height: 82 } ] },
    { id: "E" },
  ],
};

test("identical openings share a mark and count; marks are numbered large to small", () => {
  const s = layoutOpeningSchedule({}, plan);
  assert.equal(s.ok, true);
  assert.equal(s.doors, 2); assert.equal(s.windows, 3);
  assert.deepEqual(s.rows.map((r) => [r.mark, r.count]), [["D1", 2], ["W1", 2], ["W2", 1]]);
  assert.deepEqual(s.rows[1].locations.map((l) => l.wall), ["N", "S"]);
});

test("sill height is header height less opening height; doors have none; default header height is used", () => {
  const s = layoutOpeningSchedule({}, plan);
  assert.equal(s.rows[1].sillHeight, 32);               // 80 - 48
  assert.equal(s.rows[2].sillHeight, 46);               // 82 - 36, from defaultHeaderHeight
  assert.equal(s.rows[0].sillHeight, 0);
});

test("unit size is the rough opening less the typed allowance", () => {
  const s = layoutOpeningSchedule({ unitAllowance: 0.75 }, plan);
  assert.equal(s.rows[1].unitWidth, 35.25); assert.equal(s.rows[1].unitHeight, 47.25);
});

test("different header height or size makes a different mark", () => {
  const p = { walls: [{ id: "A", openings: [
    { kind: "window", offset: 0, width: 36, height: 48, headerHeight: 80 },
    { kind: "window", offset: 50, width: 36, height: 48, headerHeight: 84 },
    { kind: "window", offset: 100, width: 36, height: 48, headerHeight: 80, header: "2x12" } ] }] };
  assert.equal(layoutOpeningSchedule({}, p).rows.length, 3);
});

test("no openings, bad settings, text and CSV (formula cells neutralised)", () => {
  assert.equal(layoutOpeningSchedule({}, { walls: [{ id: "A" }] }).rows.length, 0);
  assert.ok(validateOpeningSchedule({ unitAllowance: -1 }).length);
  assert.ok(validateOpeningSchedule({ doorPrefix: "1" }).length);
  assert.equal(layoutOpeningSchedule({ unitAllowance: 9 }, plan).ok, false);
  const s = layoutOpeningSchedule({ doorPrefix: "DR" }, plan);
  assert.match(openingScheduleText(s).join("\n"), /DR1 {2}x2 {2}door {2}RO 38 x 82 in/);
  const evil = layoutOpeningSchedule({}, { walls: [{ id: "=cmd()", openings: [{ kind: "door", offset: 0, width: 30, height: 80, headerHeight: 82 }] }] });
  const csv = openingScheduleCsv(evil);
  assert.equal(csv.split("\n").length, 2);
  assert.match(csv, /"'=cmd\(\): door"/);
});

test("header height must be a positive number at least as tall as the opening", () => {
  const bad = (hh) => layoutOpeningSchedule({}, { walls: [{ id: "A", openings: [{ kind: "window", width: 36, height: 48, headerHeight: hh }] }] });
  assert.equal(bad("80").ok, false);
  assert.equal(bad(-5).ok, false);
  assert.equal(bad(40).ok, false);
  assert.equal(bad(48).ok, true);
  assert.equal(layoutOpeningSchedule({}, { defaultHeaderHeight: "x", walls: [] }).ok, false);
});

test("a default header height below a window's height is refused, not a negative sill", () => {
  const r = layoutOpeningSchedule({}, { defaultHeaderHeight: 60, walls: [{ id: "A", openings: [{ kind: "window", width: 36, height: 72, offset: 10 }] }] });
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /defaultHeaderHeight \(60\)/);
  assert.equal(layoutOpeningSchedule({}, { defaultHeaderHeight: 60, walls: [{ id: "A", openings: [{ kind: "door", width: 36, height: 80, offset: 10 }] }] }).ok, true);
});

// Code screens (2021 IRC R310.2, R308.4.2, R308.4.3), hand-worked from the rough opening.
import { codeChecks, nearDoorGlazing } from "./openingschedule.mjs";

test("egress screen: a sill above 44 in, a small rough opening and the grade-floor band are ruled out; the rest is left to the maker", () => {
  const w = (width, height, sillHeight) => codeChecks({ kind: "window", width, height, headerHeight: sillHeight + height, sillHeight });
  assert.match(w(36, 36, 46).egress, /^no: sill 46 in is above 44 in \(R310\.2\.3\)/);   // a bath window over a vanity
  assert.match(w(36, 48, 44).egress, /^check:/);                                       // exactly 44 in is allowed
  assert.match(w(19.5, 60, 30).egress, /^no: .*R310\.2\.2/);                            // under 20 in wide
  assert.match(w(48, 23.5, 30).egress, /^no: .*R310\.2\.2/);                            // under 24 in high
  assert.match(w(24, 29, 30).egress, /^no: rough opening 4\.83 sq ft, under 5 sq ft/); // 696 sq in
  assert.match(w(30, 26, 30).egress, /^grade floor only: rough opening 5\.42 sq ft/);  // 780 sq in: between 5 and 5.7
  assert.match(w(36, 24, 30).egress, /^check:/);                                       // 864 sq in = 6 sq ft
  assert.equal(codeChecks({ kind: "door", width: 36, height: 80, headerHeight: 82, sillHeight: 0 }).egress, null);
  assert.equal(codeChecks({ kind: "window", width: 36, height: 48, headerHeight: null, sillHeight: null }).egress, null);
});

test("R308.4.3 screen needs every condition: a pane that could be over 9 sq ft, bottom under 18 in, top over 36 in", () => {
  const g = (width, height, sillHeight) => codeChecks({ kind: "window", width, height, headerHeight: sillHeight + height, sillHeight }).safetyGlazing;
  assert.match(g(72, 60, 16), /^check: R308\.4\.3/);   // 30 sq ft rough opening, 16 in sill, top at 76 in
  assert.equal(g(72, 60, 18), null);                    // 18 in is not under 18
  assert.equal(g(36, 36, 12), null);                    // exactly 9 sq ft of rough opening: no pane can be larger
  assert.equal(g(72, 20, 12), null);                    // top at 32 in, not over 36
});

test("R308.4.2 screen: a window within 24 in of a door in the same wall, sill under 60 in; farther, higher or no offset is skipped", () => {
  const door = { kind: "door", label: "Entry", offset: 100, width: 36, height: 80 };
  const near = { kind: "window", offset: 160, width: 24, height: 36, headerHeight: 80 };   // 24 in past the door's edge
  const far = { kind: "window", offset: 160.5, width: 24, height: 36, headerHeight: 80 };  // 24.5 in
  const high = { kind: "window", offset: 40, width: 36, height: 18, headerHeight: 80 };   // 22 in left of the door, sill 62 in
  const left = { kind: "window", offset: 40, width: 48, height: 48 };                     // 12 in left, sill from the default 80
  const loose = { kind: "window", width: 24, height: 36 };
  const m = nearDoorGlazing([door, near, far, high, left, loose], 80);
  assert.equal(m.get(near), "24 in from Entry: check R308.4.2 safety glazing");
  assert.equal(m.get(left), "12 in from Entry: check R308.4.2 safety glazing");
  assert.equal(m.has(far), false); assert.equal(m.has(high), false); assert.equal(m.has(loose), false);
});

test("the schedule carries the screens: per mark in the rows, per opening in locations, and as two CSV columns", () => {
  const p = { defaultHeaderHeight: 80, walls: [
    { id: "Front", openings: [ { kind: "door", label: "Entry", offset: 100, width: 36, height: 80 }, { kind: "window", label: "Sidelight", offset: 140, width: 24, height: 72, headerHeight: 80 } ] },
    { id: "Bath", openings: [ { kind: "window", label: "Over tub", offset: 30, width: 36, height: 30 } ] },
    { id: "Living", openings: [ { kind: "window", label: "Picture", offset: 30, width: 72, height: 64 } ] } ] };
  const s = layoutOpeningSchedule({}, p);
  const byLabel = (l) => s.rows.find((r) => r.locations.some((x) => x.label === l));
  assert.match(byLabel("Over tub").egress, /^no: sill 50 in/);
  assert.match(byLabel("Picture").safetyGlazing, /R308\.4\.3/);        // sill 16 in, 32 sq ft
  assert.match(byLabel("Sidelight").egress, /^check:/);                // 24 x 72 in, 12 sq ft: big enough in rough
  assert.match(byLabel("Sidelight").safetyGlazing, /R308\.4\.3/);      // sill 8 in, top 80 in, 12 sq ft
  assert.equal(byLabel("Sidelight").locations[0].note, "4 in from Entry: check R308.4.2 safety glazing");
  const csv = openingScheduleCsv(s).split("\n");
  assert.match(csv[0], /,egress_irc_r310,safety_glazing_irc_r308$/);
  assert.ok(csv.some((l) => l.includes("Front: Sidelight 4 in from Entry: check R308.4.2 safety glazing")));
  assert.match(openingScheduleText(s).join("\n"), /2021 IRC/);
});
