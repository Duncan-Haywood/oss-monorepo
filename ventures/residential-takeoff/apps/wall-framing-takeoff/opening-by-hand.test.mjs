// Opening framing checked by hand through the CLI (quality audit 2026-11-19,
// r4/r5 "jack geometry is guarded by two tests; a hand-checked jack/king
// assertion in the CLI layer would harden it"). Every expected number below is
// worked out in the comments from the plan, not read back from the engine.
// The gable case runs the same opening through layoutGable, which since
// 2026-12-01 shares frameOpening/frameSill with layoutWall.
import { test } from "node:test";
import assert from "node:assert/strict";
import { main } from "./cli.mjs";

const run = (plan) => {
  const { code, out } = main(["p.json", "--json"], () => JSON.stringify(plan));
  assert.equal(code, 0, out);
  return JSON.parse(out).walls[0].members;
};
const pick = (ms, kind, label) => ms.filter((m) => m.kind === kind && (!label || m.label.startsWith(label))).map((m) => [m.x, m.length]);

// 10 ft 2x4 wall, defaults: 16 in o.c., 92-5/8 in precut studs, header height 82-1/2 in,
// one jack and one king a side. Window W: rough opening 36 to 72 in, 48 in tall, 2x10 header.
const window = { kind: "window", label: "W", offset: 36, width: 36, height: 48, header: "2x10" };

test("a window on a flat wall: kings, jacks, header, sill and cripples by hand", () => {
  const ms = run({ walls: [{ id: "A", length: 120, stud: "2x4", openings: [window] }] });
  // Jacks sit against the rough opening: 36 - 1.5 = 34.5 and 72. A jack runs from the
  // bottom plate (1.5) to the header's underside (82.5): 82.5 - 1.5 = 81.
  assert.deepEqual(pick(ms, "jack"), [[34.5, 81], [72, 81]]);
  // Kings outside the jacks: 34.5 - 1.5 = 33 and 72 + 1.5 = 73.5, full precut length.
  assert.deepEqual(pick(ms, "king"), [[33, 92.625], [73.5, 92.625]]);
  // Header spans jack to jack, 34.5 to 73.5 = 39 in; a bearing 2x4 wall gets 2 plies.
  assert.deepEqual(pick(ms, "header"), [[34.5, 39], [34.5, 39]]);
  // Top cripples: plate underside 1.5 + 92.625 = 94.125, header top 82.5 + 9.25 = 91.75,
  // so 2.375 long, on the layout marks (16k - 0.75) inside 34.5..73.5: 47.25 and 63.25.
  assert.deepEqual(pick(ms, "cripple", "top"), [[47.25, 2.375], [63.25, 2.375]]);
  // Sill: rough bottom 82.5 - 48 = 34.5, one ply 36 long laid under it (y = 34.5 - 1.5 = 33). Bottom cripples run from the
  // bottom plate to the sill: 34.5 - 1.5 - 1.5 = 31.5, one at each side (36, 72 - 1.5 = 70.5)
  // and on the marks between (47.25, 63.25).
  assert.deepEqual(ms.filter((m) => m.kind === "sill").map((m) => [m.x, m.y, m.length]), [[36, 33, 36]]);
  assert.deepEqual(pick(ms, "cripple", "bottom"), [[36, 31.5], [47.25, 31.5], [63.25, 31.5], [70.5, 31.5]]);
  // Common studs on every mark clear of the 33..75 framing zone, plus the end studs.
  assert.deepEqual(pick(ms, "stud").map(([x]) => x), [0, 15.25, 31.25, 79.25, 95.25, 111.25, 118.5]);
});

test("the same window in a 6/12 gable: kings reach the slope, jacks and sill do not change", () => {
  const ms = run({ walls: [{ id: "A", length: 120, stud: "2x4", gable: { pitch: 6 }, openings: [window] }] });
  // Peak at 60, rise 0.5 in per inch each side. A king takes the long point of its cut:
  // left king 33..34.5 rises to 0.5 * 34.5 = 17.25 -> 92.625 + 17.25 = 109.875;
  // right king 73.5..75 rises to 0.5 * (120 - 73.5) = 23.25 -> 115.875.
  assert.deepEqual(pick(ms, "king"), [[33, 109.875], [73.5, 115.875]]);
  assert.deepEqual(pick(ms, "jack"), [[34.5, 81], [72, 81]]);
  assert.deepEqual(pick(ms, "header"), [[34.5, 39], [34.5, 39]]);
  // Top cripples add the rise over their long edge: 47.25..48.75 -> 2.375 + 24.375 = 26.75;
  // 63.25..64.75 (right of the peak) -> 2.375 + 0.5 * (120 - 63.25) = 2.375 + 28.375 = 30.75.
  assert.deepEqual(pick(ms, "cripple", "top"), [[47.25, 26.75], [63.25, 30.75]]);
  assert.deepEqual(ms.filter((m) => m.kind === "sill").map((m) => [m.x, m.y, m.length]), [[36, 33, 36]]);
  assert.deepEqual(pick(ms, "cripple", "bottom"), [[36, 31.5], [47.25, 31.5], [63.25, 31.5], [70.5, 31.5]]);
});
