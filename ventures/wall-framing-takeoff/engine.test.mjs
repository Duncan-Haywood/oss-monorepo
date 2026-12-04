import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseLength, formatLength, formatInches, layoutWall, verifyWall, validatePlan, takeoff, samplePlan,
  plateLaps, optimizeStock, exactStock, simplexMaxLE, boundedKnapsack, cutList, toCsv, PRECUT, defaultStock,
} from "./engine.mjs";

const base = () => ({ ...samplePlan(), walls: [] });
const count = (w, kind) => w.members.filter((m) => m.kind === kind).length;
const lengths = (w, kind) => w.members.filter((m) => m.kind === kind).map((m) => m.length);

function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

test("lengths parse the way a framer writes them", () => {
  assert.equal(parseLength("12' 6-1/2\""), 150.5);
  assert.equal(parseLength("12ft 6in"), 150);
  // curly quotes and one-glyph fractions from phone keyboards
  assert.equal(parseLength("8\u2019 6\u201d"), 102);
  assert.equal(parseLength("8\u2019"), 96);
  assert.equal(parseLength("8' 6\u00bd\""), 102.5);
  assert.equal(parseLength("5\u00be"), 5.75);
  assert.equal(parseLength("\u215d\""), 0.625);
  assert.equal(parseLength("150 1/2"), 150.5);
  // thousands separators: exact 3-digit groups only
  assert.equal(parseLength("1,200"), 1200);
  assert.equal(parseLength("1,200'"), 14400);
  assert.ok(Number.isNaN(parseLength("1,5")));
  assert.equal(parseLength("92-5/8"), 92.625);
  assert.equal(parseLength("40'"), 480);
  assert.equal(parseLength("1/8"), 0.125);
  assert.equal(parseLength(96), 96);
  assert.ok(Number.isNaN(parseLength("abc")));
  assert.ok(Number.isNaN(parseLength("")));
  assert.ok(Number.isNaN(parseLength("3/0")));
  assert.equal(formatLength(150.5), "12' 6-1/2\"");
  assert.equal(formatLength(480), "40' 0\"");
  assert.equal(formatInches(92.625), "92-5/8\"");
  assert.equal(formatInches(0.375), "3/8\"");
  for (let x = 0; x < 600; x += 0.0625 * 7) assert.equal(parseLength(formatLength(x)), Math.round(x * 16) / 16);
});

test("a plain 10 ft wall at 16 on center has nine studs, the second centred on 16", () => {
  const plan = base();
  const w = layoutWall(plan, { id: "A", length: 120 });
  const studs = w.members.filter((m) => m.kind === "stud").map((m) => m.x);
  assert.deepEqual(studs, [0, 15.25, 31.25, 47.25, 63.25, 79.25, 95.25, 111.25, 118.5]);
  assert.equal(count(w, "plate"), 3);
  assert.deepEqual(lengths(w, "stud"), Array(9).fill(PRECUT["8ft"]));
  assert.equal(w.height, 97.125);
  assert.deepEqual(verifyWall(w, { id: "A", length: 120 }), []);
});

test("a window gets kings, jacks, a header, a sill and cripples on layout, all hand-checked", () => {
  const plan = base();
  const wall = { id: "A", length: 120, openings: [{ kind: "window", offset: 40, width: 36, height: 48, header: "2x10" }] };
  const w = layoutWall(plan, wall);
  assert.equal(count(w, "stud"), 7); // the two layout studs at 47-1/4 and 63-1/4 fall in the opening
  assert.deepEqual(w.members.filter((m) => m.kind === "king").map((m) => m.x).sort((a, b) => a - b), [37, 77.5]);
  assert.deepEqual(lengths(w, "jack"), [81, 81]); // header height 82-1/2 less the bottom plate
  assert.deepEqual(lengths(w, "header"), [39, 39]); // 36 + one jack each side, two plies
  assert.deepEqual(lengths(w, "sill"), [36]);
  const top = w.members.filter((m) => m.label.startsWith("top cripple"));
  assert.deepEqual(top.map((m) => [m.x, m.length]), [[47.25, 2.375], [63.25, 2.375]]); // 94-1/8 - 82-1/2 - 9-1/4
  const bottom = w.members.filter((m) => m.label.startsWith("bottom cripple"));
  assert.deepEqual(bottom.map((m) => m.x), [40, 47.25, 63.25, 74.5]);
  assert.deepEqual([...new Set(bottom.map((m) => m.length))], [31.5]); // sill at 34-1/2, one sill ply, one plate
  assert.deepEqual(verifyWall(w, wall), []);
});

test("a door cuts the bottom plate and has no sill", () => {
  const plan = base();
  const wall = { id: "A", length: 144, openings: [{ kind: "door", offset: 50, width: 38, height: 82.5, header: "2x12" }] };
  const w = layoutWall(plan, wall);
  const bottoms = w.members.filter((m) => m.label === "bottom plate").map((m) => [m.x, m.length]);
  assert.deepEqual(bottoms, [[0, 50], [88, 56]]);
  assert.equal(count(w, "sill"), 0);
  assert.ok(w.notes.some((n) => /3\/8" .*shim/.test(n) || /gap too small/.test(n)));
  assert.deepEqual(verifyWall(w, wall), []);
});

test("long plates are spliced over full studs, cap joints at least the lap away from top joints", () => {
  const plan = base();
  for (const L of [200, 250, 300, 400, 480, 600]) {
    const wall = { id: "A", length: L, corner: true, tees: [L / 3] };
    const w = layoutWall(plan, wall);
    assert.deepEqual(verifyWall(w, wall), [], `length ${L}`);
    for (const c of w.joints.cap) for (const t of w.joints.top) assert.ok(Math.abs(c - t) >= plan.topPlateLap - 1e-9, `${L}: cap ${c} top ${t}`);
    for (const m of w.members.filter((mm) => mm.kind === "plate")) assert.ok(m.length <= 192 + 1e-9, `${L}: plate ${m.length}`);
  }
});

test("random walls lay out cleanly: nothing overlaps, every opening is clear (400 seeded walls)", () => {
  const rand = rng(7);
  let checked = 0;
  for (let n = 0; n < 400; n++) {
    const plan = base();
    plan.studSpacing = [16, 24, 19.2][n % 3];
    plan.studLength = Object.values(PRECUT)[n % 3];
    const L = Math.round(48 + rand() * 520);
    const stud = rand() < 0.3 ? "2x6" : "2x4";
    const openings = [];
    let at = 6 + rand() * 30;
    while (at < L - 60) {
      const width = Math.round(18 + rand() * 70);
      const kind = rand() < 0.4 ? "door" : "window";
      const jacks = width > 60 ? 2 : 1;
      if (at + width + 12 > L - 6) break;
      openings.push({ kind, label: `o${openings.length}`, offset: at + 3 * jacks, width, height: kind === "door" ? 82.5 : Math.round(24 + rand() * 40), header: ["2x8", "2x10", "2x12"][Math.floor(rand() * 3)], jacks });
      at += width + 12 + 6 * jacks + rand() * 60;
    }
    const wall = { id: `W${n}`, length: L, stud, corner: rand() < 0.5, tees: rand() < 0.5 ? [Math.round(10 + rand() * (L - 20))] : [], openings };
    plan.walls = [wall];
    const errors = validatePlan(plan);
    if (errors.length) continue; // a tee inside an opening's king zone, for example
    const w = layoutWall(plan, wall);
    assert.deepEqual(verifyWall(w, wall), [], `wall ${n}: ${JSON.stringify(wall)}`);
    checked++;
  }
  assert.ok(checked > 300, `only ${checked} walls were valid`);
});

test("plan problems are reported in words, not thrown", () => {
  const plan = base();
  plan.walls = [
    { id: "A", length: 120, openings: [{ kind: "window", offset: 0.5, width: 30, height: 40, header: "2x10" }] },
    { id: "A", length: 6 },
    { id: "B", length: 120, openings: [{ kind: "window", offset: 20, width: 30, height: 40, header: "2x10" }, { kind: "door", offset: 52, width: 30, height: 82.5, header: "2x10" }] },
    { id: "C", length: 120, openings: [{ kind: "window", offset: 30, width: 30, height: 40, header: "2x12", headerHeight: 90 }] },
    { id: "D", length: 120, openings: [{ kind: "window", offset: 30, width: 30, height: 80, header: "2x10" }] },
  ];
  const errors = validatePlan(plan);
  assert.ok(errors.some((e) => /Wall A.*run past the end studs/.test(e)));
  assert.ok(errors.some((e) => /two walls have this name/.test(e)));
  assert.ok(errors.some((e) => /Wall B.*overlap/.test(e)));
  assert.ok(errors.some((e) => /Wall C.*does not fit under the top plates/.test(e)));
  assert.ok(errors.some((e) => /Wall D.*sill is below the bottom plate/.test(e)));
  const r = takeoff(plan);
  assert.equal(r.ok, false);
});

test("simplex solves a known LP and returns its dual", () => {
  // max 3a + 5b, a <= 4, 2b <= 12, 3a + 2b <= 18 -> a=2, b=6, value 36; duals (0, 1.5, 1).
  const r = simplexMaxLE([[1, 0], [0, 2], [3, 2]], [3, 5], [4, 12, 18]);
  assert.ok(Math.abs(r.value - 36) < 1e-9);
  assert.deepEqual(r.y.map((v) => Math.round(v * 1e9) / 1e9), [2, 6]);
  assert.deepEqual(r.x.map((v) => Math.round(v * 1e9) / 1e9), [0, 1.5, 1]);
});

test("bounded knapsack respects bounds and capacity", () => {
  const r = boundedKnapsack([5, 4, 3], [10, 7, 5], [1, 2, 3], 12);
  assert.equal(r.value, 22); // 5 + 4 + 3 -> 10 + 7 + 5
  assert.ok(r.counts.every((c, i) => c <= [1, 2, 3][i]));
  assert.ok(r.counts.reduce((s, c, i) => s + c * [5, 4, 3][i], 0) <= 12);
});

test("the optimiser covers every piece, stays above its bound, and matches the exact cheapest order on seeded cases", () => {
  const rand = rng(11);
  let lpExact = 0;
  let total = 0;
  for (let n = 0; n < 120; n++) {
    const pieces = Array.from({ length: 2 + Math.floor(rand() * 4) }, () => ({ length: Math.round((12 + rand() * 170) * 8) / 8, qty: 1 + Math.floor(rand() * 4) }));
    const stock = [8, 10, 12, 14, 16].map((f) => ({ length: f * 12, price: n % 2 ? Math.round(f * (0.8 + 0.08 * f + rand() * 0.3) * 100) / 100 : f }));
    const res = optimizeStock(pieces, stock, 0.125);
    // Every piece is cut, and every board holds what is cut from it.
    const want = pieces.flatMap((p) => Array(p.qty).fill(p.length)).sort((a, b) => a - b);
    const got = res.bars.flatMap((b) => b.cuts.map((c) => c.length)).sort((a, b) => a - b);
    assert.deepEqual(got, want);
    for (const b of res.bars) assert.ok(b.cuts.reduce((s, c) => s + c.length + 0.125, 0) <= b.length + 0.125 + 1e-9);
    assert.ok(res.cost >= res.lpBound - 1e-6, `cost ${res.cost} below LP bound ${res.lpBound}`);
    assert.ok(res.cost <= res.ffdCost + 1e-9);
    const items = pieces.map((p) => ({ w: Math.ceil(p.length * 16 - 1e-6) + 2, d: p.qty }));
    const boards = stock.map((s) => ({ ...s, cap: s.length * 16 + 2 }));
    const exact = exactStock(items, boards, 1e8);
    if (!exact) continue;
    total++;
    assert.ok(Math.abs(res.cost - exact.cost) < 1e-6, `case ${n}: ${res.cost} vs exact ${exact.cost}`);
    assert.ok(exact.cost >= res.lpBound - 1e-6);
    if (Math.abs(res.lpCost - exact.cost) < 1e-6) lpExact++;
  }
  assert.ok(total >= 100, `exact solved only ${total}`);
  assert.ok(lpExact / total > 0.7, `LP rounding matched exact on ${lpExact}/${total}`);
});

// exactStock stops a state's scan once the best equals a proven floor (cents, 2026-12-04). This is
// the plain DP it replaced: every pattern, every state, in dollars, no bitsets, no early stop.
// Same patterns in the same order, so the answer (cost to the last bit, and each bar) must match.
function referenceExactStock(items, boards) {
  const n = items.length;
  const radix = items.map((it) => it.d + 1);
  const states = radix.reduce((a, b) => a * b, 1);
  let pats = [];
  boards.forEach((bd, k) => {
    const c = new Array(n).fill(0);
    const rec = (i, room) => {
      if (i === n) { if (c.some((v) => v)) pats.push({ board: k, counts: [...c], price: bd.price }); return; }
      for (let v = 0; v <= items[i].d && v * items[i].w <= room; v++) { c[i] = v; rec(i + 1, room - v * items[i].w); }
      c[i] = 0;
    };
    rec(0, bd.cap);
  });
  const cheapest = new Map();
  for (const p of pats) { const key = p.counts.join(","); const kept = cheapest.get(key); if (!kept || p.price < kept.price - 1e-12) cheapest.set(key, p); }
  pats = pats.filter((p) => cheapest.get(p.counts.join(",")) === p);
  const mult = [];
  for (let i = 0, m = 1; i < n; i++) { mult.push(m); m *= radix[i]; }
  const digits = (idx) => radix.map((r, i) => Math.floor(idx / mult[i]) % r);
  const f = new Array(states).fill(Infinity);
  const how = new Array(states).fill(-1);
  f[0] = 0;
  for (let idx = 1; idx < states; idx++) {
    const d = digits(idx);
    pats.forEach((p, j) => {
      if (!p.counts.every((v, i) => v <= d[i])) return;
      const v = p.price + f[idx - p.counts.reduce((s, x, i) => s + x * mult[i], 0)];
      if (v < f[idx] - 1e-12) { f[idx] = v; how[idx] = j; }
    });
  }
  const bars = [];
  for (let idx = states - 1; idx > 0; idx -= pats[how[idx]].counts.reduce((s, x, i) => s + x * mult[i], 0)) {
    const p = pats[how[idx]];
    const pieces = p.counts.flatMap((v, i) => Array(v).fill(i));
    bars.push({ board: p.board, pieces, used: pieces.reduce((s, i) => s + items[i].w, 0) });
  }
  return { cost: f[states - 1], bars };
}

test("exactStock's early stop gives the plain DP's answer, cost bit for bit", () => {
  const rand = rng(29);
  const priceSets = [[1], [7.72], [3.98, 5.47, 6.97], [10, 15, 20], [0.1, 0.2, 0.3], [12.35, 12.35], [0, 2.5], [40 / 3, 7]];
  let checked = 0;
  for (let n = 0; n < 160; n++) {
    const prices = priceSets[n % priceSets.length];
    const boards = prices.map((price, k) => ({ cap: 770 + 384 * k + 32 * Math.floor(rand() * 3), price }));
    const items = Array.from({ length: 1 + Math.floor(rand() * 4) }, () => ({ w: 2 + 16 * (12 + Math.floor(rand() * 60)), d: 1 + Math.floor(rand() * 4) }));
    if (items.some((it) => !boards.some((b) => b.cap >= it.w))) continue;
    const got = exactStock(items, boards, 1e8);
    const want = referenceExactStock(items, boards);
    assert.ok(got, `case ${n} ran out of work`);
    assert.ok(Object.is(got.cost, want.cost), `case ${n}: cost ${got.cost} vs ${want.cost}`);
    assert.deepEqual(got.bars, want.bars, `case ${n}`);
    checked++;
  }
  assert.ok(checked >= 120, `only ${checked} cases`);
});

test("a piece longer than every board is an error, not a silent drop", () => {
  assert.throws(() => optimizeStock([{ length: 200, qty: 1 }], [{ length: 192, price: 16 }]), /longer than every board/);
});

test("the example house: a complete, consistent takeoff close to its lower bound", () => {
  const plan = samplePlan();
  const r = takeoff(plan);
  assert.equal(r.ok, true);
  r.walls.forEach((w, i) => assert.deepEqual(verifyWall(w, plan.walls[i]), [], w.id));
  const pieces = r.cuts.reduce((s, c) => s + c.qty, 0);
  const cut = r.orders.reduce((s, o) => s + o.bars.reduce((t, b) => t + b.cuts.length, 0), 0);
  assert.equal(cut, pieces);
  assert.ok(r.summary.gap >= -1e-9 && r.summary.gap < 0.005, `gap ${r.summary.gap}`);
  assert.ok(r.summary.cost < r.summary.naiveCost);
  assert.equal(cutList(r.walls).length, r.cuts.length);
  const csv = toCsv(r);
  assert.match(csv, /^section,size,length_in,length,qty,detail\n/);
  assert.match(csv, /precut stud/);
});

test("default stock carries the precut stud for the wall height asked", () => {
  assert.ok(defaultStock(PRECUT["9ft"]).some((s) => s.label === "precut stud" && s.length === PRECUT["9ft"]));
  assert.ok(!defaultStock(PRECUT["9ft"]).some((s) => s.length === PRECUT["8ft"]));
});

// ---- sheathing ----
import { sheathe, defaultSheathing, panelBreaks, nailerCuts } from "./sheathing.mjs";

const sheathed = (plan) => { const r = takeoff(plan); return { r, s: sheathe({ ...plan, sheathing: defaultSheathing() }, r) }; };

test("a plain 10 ft wall at 16 on center: joints on studs at 48 and 96, a 24 in last panel", () => {
  const plan = { ...base(), walls: [{ id: "A", length: 120, stud: "2x4" }] };
  const { s } = sheathed(plan);
  assert.ok(s.ok);
  assert.deepEqual(s.walls[0].panels.map((p) => [p.x0, p.x1]), [[0, 48 - 0], [48, 96], [96, 120]].map(([a, b]) => [a, b]));
  assert.deepEqual(s.walls[0].check, []);
  // 97-1/8 in of wall needs a 4x9 sheet; three strips (48, 48, 24) share two sheets: 48 | 48 | 24 does not pack, so three
  assert.equal(s.sheet.length, 108);
  assert.equal(s.summary.panels, 3);
});

test("19.2 on center: a panel is ripped short to the last stud that fits", () => {
  const plan = { ...base(), studSpacing: 19.2, walls: [{ id: "A", length: 144, stud: "2x4" }] };
  const { s } = sheathed(plan);
  // Studs are centred on 19.2, 38.4, 57.6 ...: no 48 in panel edge lands on one from the wall start, so panels are
  // ripped short to a stud. Since 2026-12-01 the joints are chosen for whole sheets: 96 in is the 5th stud and
  // the wall end is 48 in past it, so the layout ends on a whole sheet (19.2/38.4/38.4/48 in, 4 sheets, as the
  // furthest-stud layout's 38.4/38.4/38.4/28.8).
  const ps = s.walls[0].panels;
  for (const p of ps.slice(0, -1)) assert.ok(Math.abs(p.x1 / 19.2 - Math.round(p.x1 / 19.2)) < 0.07 / 19.2, String(p.x1));
  assert.ok(ps.every((p) => p.width <= 48));
  assert.ok(ps.some((p) => p.width < 48 - 1));
  assert.deepEqual([ps.at(-1).x0, ps.at(-1).x1], [96, 144]);
  assert.equal(s.summary.sheets, 4);
  assert.deepEqual(s.walls[0].check, []);
});

test("an opening is cut out of the panel and the cut-outs add up to the opening width", () => {
  const plan = { ...base(), walls: [{ id: "A", length: 192, stud: "2x4", openings: [{ kind: "window", label: "W", offset: 60, width: 36, height: 48, header: "2x10" }] }] };
  const { s } = sheathed(plan);
  const cuts = s.walls[0].panels.flatMap((p) => p.cutouts);
  assert.equal(cuts.reduce((t, c) => t + (c.x1 - c.x0), 0), 36);
  for (const c of cuts) { assert.equal(c.y1, 82.5); assert.equal(c.y0, 82.5 - 48); }
  assert.deepEqual(s.walls[0].check, []);
});

test("interior walls marked sheathed:false are skipped", () => {
  const { s } = sheathed(samplePlan());
  assert.deepEqual(s.walls.map((w) => w.id), ["Front", "Right", "Back", "Left"]);
});

test("no sheet long enough is an error, and a shorter cover height uses the 4x8", () => {
  const plan = { ...base(), walls: [{ id: "A", length: 96, stud: "2x4" }] };
  const r = takeoff(plan);
  const a = sheathe({ ...plan, sheathing: { sheets: [{ label: "4x8", width: 48, length: 96, price: 1 }] } }, r);
  assert.equal(a.ok, false);
  const b = sheathe({ ...plan, sheathing: { sheets: [{ label: "4x8", width: 48, length: 96, price: 1 }], coverHeight: 96 } }, r);
  assert.ok(b.ok);
  assert.equal(b.summary.sheets, 2);
});

test("400 seeded random walls: panels tile the wall, every edge has framing, cost is never below the bound", () => {
  const rand = rng(77);
  let withNailer = 0;
  for (let n = 0; n < 400; n++) {
    const length = 60 + Math.floor(rand() * 40) * 12;
    const ops = [];
    let at = 24;
    for (let k = 0; k < Math.floor(rand() * 4); k++) {
      const width = [24, 36, 48, 72][Math.floor(rand() * 4)];
      const kind = rand() < 0.3 ? "door" : "window";
      if (at + width + 24 > length) break;
      ops.push(kind === "door" ? { kind, offset: at, width, height: 82.5, header: "2x10" } : { kind, offset: at, width, height: 48, header: "2x10" });
      at += width + 30 + Math.floor(rand() * 60);
    }
    const plan = { ...base(), studSpacing: [16, 19.2, 24][Math.floor(rand() * 3)], walls: [{ id: "W", length, stud: "2x4", corner: rand() < 0.5, openings: ops }] };
    const { r, s } = sheathed(plan);
    if (!r.ok || !s.ok || !s.walls.length) continue;
    const w = s.walls[0];
    assert.deepEqual(w.check, [], JSON.stringify(plan));
    assert.equal(w.panels.reduce((t, p) => t + p.width, 0), length);
    assert.ok(s.summary.cost >= s.summary.bound - 1e-9);
    assert.ok(s.summary.sheets <= s.summary.panels);
    withNailer += w.nailers.length > 0 ? 1 : 0;
  }
  assert.ok(withNailer >= 0);
});

test("panelBreaks: nothing in reach and no opening gives null", () => {
  assert.equal(panelBreaks(200, [0, 100, 200], 48, 12, []), null);
});

test("blocking: rows sit between full studs, skip openings, and a 12 ft wall gets fire blocking", () => {
  const plan = { ...base(), studLength: 140.625, blocking: { fire: true } };
  const wall = { id: "A", length: 240, stud: "2x4", openings: [{ kind: "window", offset: 100, width: 36, height: 48, header: "2x6", headerHeight: 100 }] };
  plan.walls = [wall];
  const w = layoutWall(plan, wall);
  assert.deepEqual(verifyWall(w, wall), []);
  const bl = w.members.filter((m) => m.kind === "blocking");
  assert.ok(bl.length > 0);
  assert.ok(bl.every((m) => m.label === "fire blocking" && Math.abs(m.y + 0.75 - (1.5 + 140.625 / 2)) < 1e-9));
  assert.ok(bl.every((m) => m.x + m.w <= 100 || m.x >= 136));
  assert.ok(takeoff(plan).cuts.some((c) => c.kind === "blocking" || c.kind === "fire blocking"));
  const flat = { ...plan, blocking: undefined };
  assert.equal(layoutWall(flat, wall).members.filter((m) => m.kind === "blocking").length, 0);
  assert.ok(layoutWall(flat, wall).notes.some((n) => n.includes("fire blocking")));
  const two = { ...base(), blocking: { rows: 2 } };
  const w2 = layoutWall(two, { id: "B", length: 96, stud: "2x4" });
  assert.equal(new Set(w2.members.filter((m) => m.kind === "blocking").map((m) => m.y)).size, 2);
});

test("sheathing: a joint over an opening with no cripples comes back as a sized nailer piece", () => {
  const plan = { ...base(), studSpacing: 24, walls: [{ id: "N", length: 240, stud: "2x4", corner: false, openings: [{ kind: "door", offset: 20, width: 100, height: 82.5, header: "2x10" }] }] };
  const r = takeoff(plan);
  assert.ok(r.ok, JSON.stringify(r.errors));
  r.walls[0].members = r.walls[0].members.filter((m) => m.kind !== "cripple");
  const s = sheathe({ ...plan, sheathing: defaultSheathing() }, r);
  assert.ok(s.ok);
  const w = s.walls[0];
  assert.ok(w.nailers.length > 0);
  assert.equal(w.nailerPieces.length, w.nailers.length);
  const hdr = r.walls[0].members.find((m) => m.kind === "header");
  for (const p of w.nailerPieces) {
    assert.equal(p.size, "2x4");
    assert.ok(Math.abs(p.length - (94.125 - (hdr.y + hdr.h))) < 0.07, JSON.stringify(p));
  }
  assert.ok(s.notes.some((n) => /2x4 nailer .* long/.test(n)));
  const nl = s.nailerLumber;
  assert.equal(nl.cuts.reduce((t, c) => t + c.qty, 0), w.nailerPieces.length);
  assert.ok(nl.cuts.every((c) => c.kind === "nailer" && c.size === "2x4" && c.walls.includes("N")));
  assert.ok(nl.orders.length === 1 && nl.orders[0].boards >= 1 && nl.cost > 0);
  assert.ok(nl.orders[0].lines.every((l) => l.length >= nl.cuts[0].length));
});

test("sheathing nailers join the cut list and the lumber order", () => {
  const plan = { ...base(), studSpacing: 24, walls: [{ id: "N", length: 240, stud: "2x4", corner: false, openings: [{ kind: "door", offset: 20, width: 100, height: 82.5, header: "2x10" }] }] };
  const r = takeoff(plan);
  r.walls[0].members = r.walls[0].members.filter((m) => m.kind !== "cripple");
  const extra = nailerCuts(sheathe({ ...plan, sheathing: defaultSheathing() }, r));
  assert.ok(extra.length > 0);
  const n = extra.reduce((s, c) => s + c.qty, 0);
  const t = takeoff(plan, extra);
  assert.ok(t.ok);
  assert.equal(t.cuts.filter((c) => c.kind === "sheathing nailer").reduce((s, c) => s + c.qty, 0), n);
  assert.equal(t.summary.pieces, r.summary.pieces + n);
  assert.ok(t.summary.neededFeet > r.summary.neededFeet);
  assert.deepEqual(nailerCuts(null), []);
});

test("corner plate laps move piece lengths but not the plate totals", () => {
  const plain = takeoff(samplePlan());
  const p = { ...samplePlan(), plateLaps: true };
  const lapped = takeoff(p);
  assert.ok(lapped.ok);
  const sum = (r, re) => r.walls.reduce((s, w) => s + w.members.filter((m) => m.kind === "plate" && re.test(m.label)).reduce((a, m) => a + m.length, 0), 0);
  for (const re of [/top/, /cap/, /bottom/]) assert.ok(Math.abs(sum(plain, re) - sum(lapped, re)) < 1e-6);
  lapped.walls.forEach((w, i) => assert.deepEqual(verifyWall(w, p.walls[i]), []));
  const f = lapped.walls[0];
  const first = (label) => f.members.filter((m) => m.label === label).sort((a, b) => a.x - b.x)[0];
  assert.equal(first("top plate").x, 3.5); // butts against the last wall
  assert.equal(first("cap plate").x, -3.5); // runs through over it
  assert.deepEqual(plateLaps({ walls: [] }, {}), { topStart: 0, topEnd: 0, capStart: 0, capEnd: 0, capGaps: [] });
});

test("tee laps: the partition's cap runs over the through wall, whose cap is cut for it", () => {
  const p = samplePlan();
  p.plateLaps = true;
  const hall = p.walls.find((w) => w.id === "Hall");
  hall.tee = { wall: "Front", at: 168, end: "start" };
  const plain = takeoff({ ...p, walls: p.walls.map((w) => ({ ...w, tee: undefined })) });
  const r = takeoff(p);
  assert.ok(r.ok);
  r.walls.forEach((w, i) => assert.deepEqual(verifyWall(w, p.walls[i]), []));
  const caps = (res, id) => res.walls.find((w) => w.id === id).members.filter((m) => m.label === "cap plate");
  const total = (a) => a.reduce((s, m) => s + m.length, 0);
  assert.ok(Math.abs(total(caps(r, "Hall")) - total(caps(plain, "Hall")) - 3.5) < 1e-6); // runs 3.5 in over the Front wall
  assert.ok(Math.abs(total(caps(plain, "Front")) - total(caps(r, "Front")) - 3.5) < 1e-6); // cut 3.5 in for the partition
  assert.ok(caps(r, "Front").every((m) => m.x + m.length <= 168 - 1.75 + 1e-6 || m.x >= 168 + 1.75 - 1e-6));
  assert.deepEqual(plateLaps(p, p.walls.find((w) => w.id === "Front")).capGaps, [[166.25, 169.75]]);
  const bad = takeoff({ ...p, walls: p.walls.map((w) => (w.id === "Hall" ? { ...w, tee: { wall: "Nope", at: 5 } } : w)) });
  assert.ok(!bad.ok);
});

// ---- two-course sheathing ----
import { chooseCourses, jointBlocking } from "./sheathing.mjs";

const tallPlan = (len = 240, studLength = 140, openings = []) => ({ ...base(), studLength, stock: defaultStock(studLength), walls: [{ id: "A", length: len, stud: "2x4", openings }] });

test("chooseCourses: one sheet when it is long enough, else a lower sheet and an upper course of at least minCourse", () => {
  const sheets = defaultSheathing().sheets;
  assert.equal(chooseCourses(sheets, 100).length, 1);
  const c = chooseCourses(sheets, 144.5);
  assert.equal(c.length, 2);
  assert.equal(c[0].y1, 120);
  assert.ok(Math.abs(c[1].y1 - c[1].y0 - 24.5) < 1e-9);
  assert.equal(c[1].perSheet, 4); // four 24-1/2 in bands fit across a 9 ft sheet with kerf
  assert.equal(chooseCourses([{ width: 48, length: 96, price: 1 }], 200), null);
  // a lower sheet that would leave a 6 in sliver is passed over
  const d = chooseCourses(sheets, 126);
  assert.ok(d.every((x) => x.y1 - x.y0 >= 12 - 1e-9));
});

test("a wall taller than every sheet gets two courses, a blocked joint, and passes its own check", () => {
  const plan = tallPlan(240, 140, [{ kind: "window", label: "W", offset: 60, width: 36, height: 48, header: "2x10" }]);
  const r = takeoff(plan);
  const s = sheathe({ ...plan, sheathing: { ...defaultSheathing(), sheets: defaultSheathing().sheets.filter((x) => x.length <= 120) } }, r);
  assert.ok(s.ok, JSON.stringify(s.errors));
  assert.equal(s.courses.length, 2);
  const w = s.walls[0];
  assert.deepEqual(w.check, []);
  const lower = w.panels.filter((p) => p.course === 0);
  const upper = w.panels.filter((p) => p.course === 1);
  assert.equal(lower.length, upper.length);
  assert.ok(upper.every((p) => Math.abs(p.height - (s.cover - s.jointY)) < 1e-9 && p.y0 === s.jointY && p.id.endsWith("U")));
  // the window is below the joint: cut out of the lower course only
  assert.ok(lower.some((p) => p.cutouts.length) && upper.every((p) => p.cutouts.length === 0));
  assert.ok(w.jointBlocks.length > 0);
  assert.ok(w.jointBlocks.every((b) => b.size === "2x4" && b.y === s.jointY && b.length >= 1));
  assert.equal(s.summary.sheets, s.orders[0].qty + s.orders[1].qty);
  assert.ok(s.summary.areaBought >= s.summary.areaCovered);
  const rows = nailerCuts(s);
  assert.equal(rows.filter((c) => c.kind === "sheathing joint block").reduce((t, c) => t + c.qty, 0), w.jointBlocks.length);
  assert.ok(s.nailerLumber.orders.length === 1 && s.nailerLumber.cost > 0);
});

test("joint blocking skips bays an opening cuts out at the joint height", () => {
  // a window from 20 to 100 in, reaches the joint at 96 (4x8 and 4x6 sheets only)
  const plan = tallPlan(240, 140, [{ kind: "window", label: "W", offset: 100, width: 36, height: 80, header: "2x10", headerHeight: 100 }]);
  const r = takeoff(plan);
  assert.ok(r.ok, JSON.stringify(r.errors));
  const sheets = [{ label: "4x8", width: 48, length: 96, price: 1 }, { label: "4x6", width: 48, length: 72, price: 1 }];
  const s = sheathe({ ...plan, sheathing: { ...defaultSheathing(), sheets } }, r);
  assert.ok(s.ok, JSON.stringify(s.errors));
  assert.deepEqual(s.walls[0].check, []);
  for (const b of s.walls[0].jointBlocks) assert.ok(b.x + b.length <= 100 + 1e-6 || b.x >= 136 - 1e-6, JSON.stringify(b));
  const { blocks } = jointBlocking(r.walls[0], plan.walls[0].openings, plan, s.jointY);
  assert.equal(blocks.length, s.walls[0].jointBlocks.length);
});

test("two-course sheathing, 300 seeded walls: every course tiles the wall, the joint is backed along its length, cost is not below the bound", () => {
  const rand = rng(31);
  let two = 0;
  for (let n = 0; n < 300; n++) {
    const studLength = 125 + Math.floor(rand() * 30);
    const len = 72 + Math.floor(rand() * 30) * 12;
    const openings = rand() < 0.6 ? [{ kind: "window", label: "W", offset: 24 + Math.floor(rand() * 20) * 4, width: 36, height: 48, header: "2x10" }] : [];
    const plan = tallPlan(len, studLength, openings);
    const r = takeoff(plan);
    if (!r.ok) continue;
    const s = sheathe({ ...plan, sheathing: { ...defaultSheathing(), sheets: defaultSheathing().sheets.filter((x) => x.length <= 120) } }, r);
    if (!s.ok) continue;
    if (s.courses.length === 2) two++;
    for (const w of s.walls) assert.deepEqual(w.check, [], `${len}/${studLength}`);
    assert.ok(s.summary.cost >= s.summary.bound - 1e-6);
  }
  assert.ok(two > 200, `only ${two} two-course walls`);
});

// ---- horizontal sheathing ----
const horiz = (plan, over = {}) => { const r = takeoff(plan); return { r, s: sheathe({ ...plan, sheathing: { ...defaultSheathing(), orientation: "horizontal", ...over } }, r) }; };

test("horizontal sheathing: courses, staggered end joints on framing, blocked course joints, self-check passes", () => {
  const plan = tallPlan(300, 105, [{ kind: "window", label: "W", offset: 60, width: 36, height: 48, header: "2x10" }]);
  const { r, s } = horiz(plan);
  assert.ok(s.ok, JSON.stringify(s.errors));
  assert.equal(s.orientation, "horizontal");
  const w = s.walls[0];
  assert.deepEqual(w.check, []);
  const heights = [...new Set(w.panels.map((p) => p.course))].map((c) => w.panels.find((p) => p.course === c).height);
  assert.ok(Math.abs(heights.reduce((t, h) => t + h, 0) - s.cover) < 1e-9);
  assert.ok(heights.every((h) => h >= 12 - 1e-9));
  // stagger: consecutive courses share no interior joint
  const joints = (c) => w.panels.filter((p) => p.course === c).map((p) => p.x1).filter((x) => x < 300 - 1e-9);
  for (let c = 0; c + 1 < heights.length; c++) assert.ok(joints(c).every((x) => !joints(c + 1).includes(x)), `course ${c} and ${c + 1}`);
  assert.equal(w.jointBlocks.length > 0, heights.length > 1);
  assert.ok(s.summary.areaBought >= s.summary.areaCovered);
  assert.ok(s.summary.cost >= s.summary.bound - 1e-6);
  const rows = nailerCuts(s);
  assert.equal(rows.filter((c) => c.kind === "sheathing joint block").reduce((t, c) => t + c.qty, 0), w.jointBlocks.length);
  assert.ok(r.ok);
});

test("horizontal sheathing: every panel edge has framing, 200 seeded walls, no sliver courses", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 200; i++) {
    const studLength = 92 + Math.floor(rnd() * 60);
    const len = 120 + Math.floor(rnd() * 360);
    const off = 12 + Math.floor(rnd() * (len - 100));
    const plan = tallPlan(len, studLength, rnd() < 0.7 ? [{ kind: "window", label: "W", offset: off, width: 36, height: 36 + Math.floor(rnd() * 24), header: "2x10" }] : []);
    const { r, s } = horiz(plan);
    if (!r.ok || !s.ok) continue;
    for (const w of s.walls) {
      assert.deepEqual(w.check, [], `case ${i}`);
      for (const c of new Set(w.panels.map((p) => p.course))) {
        const row = w.panels.filter((p) => p.course === c);
        assert.ok(Math.abs(row.reduce((t, p) => t + p.width, 0) - len) < 1e-6);
        assert.ok(row[0].height >= 12 - 1e-9);
      }
    }
  }
});

test("horizontal sheathing is chosen from the listed sheets by cost and is off by default", () => {
  const plan = tallPlan(240, 105);
  const r = takeoff(plan);
  assert.equal(sheathe({ ...plan, sheathing: defaultSheathing() }, r).orientation, undefined);
  const s = horiz(plan).s;
  const costs = defaultSheathing().sheets.map((sh) => horiz(plan, { sheets: [sh] }).s.summary.cost);
  assert.ok(Math.abs(s.summary.cost - Math.min(...costs)) < 1e-6);
});

// ---- corner overhang ----
test("corner overhang: the earlier wall's sheathing runs past its end by the next wall's depth, checks pass", () => {
  const plan = { ...samplePlan(), plateLaps: true };
  const r = takeoff(plan);
  const off = sheathe({ ...plan, sheathing: defaultSheathing() }, r);
  const on = sheathe({ ...plan, sheathing: { ...defaultSheathing(), overhang: true } }, r);
  assert.equal(on.ok, true);
  for (const w of on.walls) {
    assert.deepEqual(w.check, [], `${w.id}: ${w.check}`);
    const wall = r.walls.find((x) => x.id === w.id);
    const end = w.panels.filter((p) => p.course === 0).at(-1).x1;
    assert.equal(end, wall.length + w.overhang);
  }
  assert.ok(on.walls.some((w) => w.overhang === 3.5));
  assert.ok(on.summary.areaCovered > off.summary.areaCovered);
  assert.ok(off.walls.every((w) => !w.overhang));
});

test("a gable wall: studs rise with the roof, plates run along the slope, the layout verifies", () => {
  const plan = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6 } }] };
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, plan.walls[0]);
  assert.deepEqual(verifyWall(w, plan.walls[0]), []);
  const studs = w.members.filter((m) => m.orient === "v").sort((a, b) => a.x - b.x);
  assert.equal(studs[0].length, plan.studLength + 0.5 * 1.5); // eave end: long point is the inner edge
  const mid = studs.reduce((best, m) => (Math.abs(m.x + 0.75 - 120) < Math.abs(best.x + 0.75 - 120) ? m : best));
  assert.ok(Math.abs(mid.length - (plan.studLength + 0.5 * 120)) < 6, "the stud at the peak is about 60 in taller");
  assert.ok(Math.abs(studs[studs.length - 1].length - studs[0].length) < 1e-9, "symmetric");
  // the two top plate runs are longer than their run by 1/cos
  const sec = Math.sqrt(1.25);
  const top = w.members.filter((m) => m.label === "top plate");
  assert.ok(Math.abs(top.reduce((s, m) => s + m.length, 0) - 240 * sec) < 1e-6);
  assert.equal(w.gable.peakRise, 60);
  // a taller stud costs more board: the takeoff goes through
  const r = takeoff(plan);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.ok(r.cuts.some((c) => c.kind === "stud" && c.length > plan.studLength + 50));
});

test("a gable stud straddling the peak reaches the peak, not just its higher edge", () => {
  const plan = { ...base(), walls: [{ id: "G", length: 224, gable: { pitch: 6 } }] };
  const w = layoutWall(plan, plan.walls[0]);
  const peak = w.members.find((m) => m.orient === "v" && m.x < 112 && m.x + 1.5 > 112);
  assert.ok(peak, "a 224 in wall at 16 in centres puts a stud across the peak");
  assert.equal(peak.length, plan.studLength + 0.5 * 112);
  assert.deepEqual(verifyWall(w, plan.walls[0]), []);
});

test("gable walls reject a flat pitch", () => {
  const plan = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 0 } }] };
  assert.ok(validatePlan(plan).some((e) => e.includes("pitch")));
});

test("an off-centre gable peak: far slope is steeper, eaves stay level, plates follow each slope, layout verifies", () => {
  const plan = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6, peak: 80 } }] };
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, plan.walls[0]);
  assert.deepEqual(verifyWall(w, plan.walls[0]), []);
  assert.equal(w.gable.peakRise, 40); // 6:12 over 80 in
  assert.ok(Math.abs(w.gable.farPitch - 3) < 1e-9, "40 in of rise over 160 in of run is 3:12");
  const studs = w.members.filter((m) => m.orient === "v").sort((a, b) => a.x - b.x);
  assert.equal(studs[0].length, plan.studLength + 0.5 * 1.5);
  assert.ok(Math.abs(studs[studs.length - 1].length - (plan.studLength + (3 / 12) * 1.5)) < 1e-9, "far eave stud rises at the far pitch");
  const top = w.members.filter((m) => m.label === "top plate");
  const want = 80 * Math.sqrt(1 + 0.25) + 160 * Math.sqrt(1 + 0.0625);
  assert.ok(Math.abs(top.reduce((s, m) => s + m.length, 0) - want) < 1e-6);
  assert.ok(takeoff(plan).ok);
  const bad = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6, peak: 1 } }] };
  assert.ok(validatePlan(bad).some((e) => e.includes("peak")));
});

test("gable walls frame openings: kings and cripples run to the slope, the layout verifies", () => {
  const ops = [
    { kind: "window", offset: 40, width: 36, height: 36, header: "2x10", headerHeight: 80, label: "W1" },
    { kind: "door", offset: 120, width: 36, height: 80, header: "2x10", headerHeight: 81.5, label: "D1" },
  ];
  const plan = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6 }, openings: ops }] };
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, plan.walls[0]);
  assert.deepEqual(verifyWall(w, plan.walls[0]), []);
  const kings = w.members.filter((m) => m.kind === "king");
  assert.equal(kings.length, 4);
  assert.ok(kings.every((k) => k.length >= plan.studLength));
  const rising = kings.find((k) => k.label === "king, D1" && k.x > 120);
  assert.ok(Math.abs(rising.length - (plan.studLength + 0.5 * Math.min(rising.x + 1.5, 240 - rising.x))) < 1e-6);
  // the door cuts the bottom plate; the window stays under it
  const bottom = w.members.filter((m) => m.label === "bottom plate");
  assert.ok(!bottom.some((m) => m.x < 156 - 1e-6 && m.x + m.w > 120 + 1e-6));
  assert.ok(w.members.some((m) => m.label === "top cripple, W1" && m.length > 0));
  const r = takeoff(plan);
  assert.ok(r.ok, JSON.stringify(r.errors));
});

// ---- rim lap ----
test("rim lap: sheathing runs below the bottom plate to cover the rim board, checks pass, sheet grows", () => {
  const plan = samplePlan();
  const r = takeoff(plan);
  const off = sheathe({ ...plan, sheathing: defaultSheathing() }, r);
  const on = sheathe({ ...plan, sheathing: { ...defaultSheathing(), rimLap: 9.25 } }, r);
  assert.equal(on.ok, true);
  assert.equal(on.rimLap, 9.25);
  for (const w of on.walls) {
    assert.deepEqual(w.check, [], `${w.id}: ${w.check}`);
    assert.ok(w.panels.every((p) => p.y0 < 0 || p.course > 0));
  }
  assert.ok(on.summary.areaCovered > off.summary.areaCovered);
  assert.ok(on.notes.some((n) => /rim board/.test(n)));
  assert.ok(on.courses[0].y0 === -9.25 || on.courses.length > 1);
});

test("a gable opening that rises into the triangle: cripples only where the roof clears the header, too-tall headers rejected", () => {
  const plan = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6 }, openings: [
    { kind: "window", offset: 100, width: 36, height: 36, header: "2x10", headerHeight: 110, label: "W1" },
  ] }] };
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, plan.walls[0]);
  assert.deepEqual(verifyWall(w, plan.walls[0]), []);
  const eave = plan.studLength + 1.5;
  const cr = w.members.filter((m) => m.label === "top cripple, W1");
  assert.ok(cr.length > 0 && cr.every((m) => m.length > 0.5));
  assert.ok(w.notes.some((n) => /above the eave line/.test(n)));
  const rise = (x) => 0.5 * Math.min(x, 240 - x);
  // each cripple's top sits on the roof line at its long point
  for (const m of cr) assert.ok(Math.abs(m.y + m.length - (eave + Math.max(rise(m.x), rise(m.x + 1.5)))) < 1e-6);
  const high = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6 }, openings: [
    { kind: "window", offset: 20, width: 36, height: 36, header: "2x10", headerHeight: 110, label: "W2" },
  ] }] };
  assert.ok(validatePlan(high).some((e) => /sloped top plate/.test(e)));
  const flat = { ...base(), walls: [{ id: "F", length: 240, openings: [{ kind: "window", offset: 100, width: 36, height: 36, header: "2x10", headerHeight: 110 }] }] };
  assert.ok(validatePlan(flat).some((e) => /under the top plates/.test(e)));
});

test("advanced framing: two-stud corners drop one backing stud, ladder tees swap backing studs for blocks, both self-check", () => {
  const wall = { id: "A", length: 240, stud: "2x4", corner: true, tees: [120] };
  const std = { ...base(), walls: [wall] };
  const adv = { ...std, advanced: { twoStudCorners: true, ladderTees: true } };
  const count = (p, kind) => layoutWall(p, wall).members.filter((m) => m.kind === kind).length;
  assert.equal(count(std, "corner"), 2);
  assert.equal(count(adv, "corner"), 1);
  assert.equal(count(std, "tee"), 2);
  assert.equal(count(adv, "tee"), 0);
  const w = layoutWall(adv, wall);
  assert.deepEqual(verifyWall(w, wall), []);
  const ladder = w.members.filter((m) => m.kind === "blocking" && m.label.startsWith("ladder blocking"));
  assert.ok(ladder.length >= 3);
  // blocks sit between the studs either side of the tee, 24 in apart, and never touch a stud
  const studs = w.members.filter((m) => m.orient === "v");
  assert.ok(ladder.every((b) => !studs.some((s) => b.x < s.x + s.w - 1e-6 && b.x + b.w > s.x + 1e-6)));
  assert.ok(ladder.every((b) => b.x < 120 && b.x + b.w > 120));
  assert.ok(takeoff(adv).ok);
});

test("advanced framing: a tee centred on a layout stud bounds its ladder with that stud instead of blocking over it", () => {
  // 24 in layout: the stud on the 96 in mark is centred where the partition lands
  const wall = { id: "A", length: 240, stud: "2x6", tees: [96] };
  const plan = { ...base(), studSpacing: 24, walls: [wall], advanced: { ladderTees: true } };
  const w = layoutWall(plan, wall);
  assert.deepEqual(verifyWall(w, wall), []);
  const ladder = w.members.filter((m) => m.kind === "blocking" && m.label.startsWith("ladder blocking"));
  assert.ok(ladder.length >= 3);
  const studs = w.members.filter((m) => m.orient === "v");
  assert.ok(ladder.every((b) => !studs.some((s) => b.x < s.x + s.w - 1e-6 && b.x + b.w > s.x + 1e-6)));
  // the blocks start at the face of the stud on the mark (found in open-house-plans' 144-house sweep, 2026-11-01)
  assert.ok(ladder.every((b) => Math.abs(b.x - (96 + 0.75)) < 1e-9));
});

test("advanced framing: a tee next to an opening falls back to standard backing with a note", () => {
  const wall = { id: "A", length: 240, stud: "2x4", tees: [120], openings: [{ kind: "window", offset: 110, width: 36, height: 48, header: "2x6", headerHeight: 80 }] };
  const plan = { ...base(), walls: [wall], advanced: { ladderTees: true } };
  const w = layoutWall(plan, wall);
  assert.ok(w.notes.some((n) => n.includes("Ladder blocking")));
  assert.deepEqual(verifyWall(w, wall), []);
});

test("advanced framing: a single top plate drops the cap plate, lowers the wall 1-1/2 in and counts the ties", () => {
  const wall = { id: "A", length: 240, stud: "2x4", corner: true, tees: [120] };
  const std = { ...base(), walls: [wall] };
  const one = { ...std, advanced: { singleTopPlate: true } };
  const a = layoutWall(std, wall);
  const b = layoutWall(one, wall);
  assert.equal(b.members.filter((m) => m.label === "cap plate").length, 0);
  assert.equal(a.height - b.height, 1.5);
  assert.deepEqual(verifyWall(b, wall), []);
  assert.deepEqual(b.joints.cap, []);
  assert.equal(b.plateTies, b.joints.top.length + 2);
  assert.ok(b.notes.some((n) => n.includes("single top plate")));
  const lenOf = (w, label) => w.members.filter((m) => m.label === label).reduce((t, m) => t + m.length, 0);
  assert.equal(lenOf(a, "cap plate"), 240);
  assert.ok(takeoff(one).ok);
});

test("gable wall sheathing: panels on full-height studs, long point sets the sheet, area matches the triangle", () => {
  const plan = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6 }, openings: [{ kind: "window", label: "W", offset: 100, width: 36, height: 36, header: "2x6" }] }] };
  const { r, s } = sheathed(plan);
  assert.ok(s.ok, JSON.stringify(s.errors));
  const g = s.gables;
  assert.ok(g, "a gable order exists");
  const gw = g.walls[0];
  assert.deepEqual(gw.check, []);
  assert.ok(Math.abs(gw.panels.reduce((t, p) => t + p.width, 0) - 240) < 1e-9, "panels span the wall");
  assert.ok(gw.panels.every((p) => p.width <= 48 + 1e-9));
  // the tallest panel is the one at the peak and needs two courses (157 in > the longest 144 in sheet)
  const tallest = gw.panels.reduce((a, b) => (b.height > a.height ? b : a));
  assert.ok(tallest.height > 144 && tallest.sheets.length === 2);
  // exact area under the roof line: eave height * run + triangle (peak rise 60 over 240) with plate thickness along the slope
  const sec = Math.sqrt(1.25);
  const eave = 1.5 + plan.studLength + 3 * sec;
  const expected = (eave * 240 + 0.5 * 240 * 60) / 144 - 36 * 36 / 144;
  assert.ok(Math.abs(g.summary.areaCovered - expected) < 1e-6, `${g.summary.areaCovered} vs ${expected}`);
  assert.ok(g.summary.areaBought >= g.summary.areaCovered);
  assert.ok(g.summary.sheets >= Math.ceil(g.summary.areaCovered / 48), "no fewer sheets than the area needs, at the longest sheet (4x12, 48 sq ft)");
});

test("nested gable courses: two like trapezoids turned against each other fill a parallelogram, hand heights", async () => {
  const { nestedHeight } = await import("./sheathing.mjs");
  // 48 wide, 20 in at the low edge and 44 at the high edge: turned, the two heights add to 64 everywhere
  const a = { width: 48, e: [20, 44] };
  assert.ok(Math.abs(nestedHeight(a, a).height - 64.125) < 1e-9);
  // a 24 in wide course 44..56 turned over the 20..44 one, same slope 1/2: 20 + x/2 + 56 - x/2 = 76
  const b = { width: 24, e: [44, 56] };
  assert.ok(Math.abs(nestedHeight(a, b).height - 76.125) < 1e-9);
  assert.ok(nestedHeight(a, b).width === 48);
  // a rectangle (no slope) just stacks: heights add
  const r = { width: 48, e: [30, 30] };
  assert.ok(Math.abs(nestedHeight(r, r).height - 60.125) < 1e-9);
});

test("nested gable courses: a peaked top (three points) nests by its breakpoints, hand heights", async () => {
  const { nestedHeight } = await import("./sheathing.mjs");
  // 48 wide, 20 at both ends and 44 at the middle peak (x = 24). Turned over itself the peak meets the peak:
  // 44 + 44 = 88 at x = 24 when mirrored onto itself; shifted halves can't help at equal width, so 88.
  const peaked = { width: 48, e: [20, 44], prof: [[0, 20], [24, 44], [48, 20]] };
  assert.ok(Math.abs(nestedHeight(peaked, peaked).height - 88.125) < 1e-9);
  // against a flat 30 in rectangle: the peak (44) plus 30 = 74
  const flat = { width: 48, e: [30, 30] };
  assert.ok(Math.abs(nestedHeight(peaked, flat).height - 74.125) < 1e-9);
  // a straight 2-point top with the same ends gives the old answer (no prof): unchanged API
  assert.ok(Math.abs(nestedHeight({ width: 48, e: [20, 44] }, { width: 48, e: [20, 44] }).height - 64.125) < 1e-9);
});

test("gable wall sheathing: sloped top courses nest on one sheet when the full order is cheaper, never dearer", () => {
  const plan = { ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6 } }] };
  const { s } = sheathed(plan);
  const g = s.gables;
  assert.ok(g.summary.nestedPairs >= 1, "the 6:12 gable has courses that nest");
  assert.ok(g.summary.cost < g.summary.unnestedCost, `${g.summary.cost} vs ${g.summary.unnestedCost}`);
  const nested = g.walls[0].panels.filter((p) => p.nestedWith);
  assert.ok(nested.length >= 2 && nested.every((p) => g.walls[0].panels.find((q) => q.id === p.nestedWith).nestedWith === p.id), "pairs point at each other");
  assert.deepEqual(g.walls[0].check, []);
  assert.ok(g.summary.areaBought >= g.summary.areaCovered);
  assert.ok(g.summary.cost >= g.summary.bound - 1e-9);
  // 8:12 on a 24 ft wall: nesting does not lower the cost, so the order equals the bounding-box one
  const steep = sheathed({ ...base(), walls: [{ id: "G", length: 288, gable: { pitch: 8 } }] }).s.gables;
  assert.equal(steep.summary.cost, steep.summary.unnestedCost);
  assert.equal(steep.summary.nestedPairs, 0);
});

test("windows a mullion apart share their kings; closer than that is refused in words", () => {
  const plan = base();
  const win = (offset, extra = {}) => ({ kind: "window", offset, width: 36, height: 48, header: "2x10", ...extra });
  // 5 in between: jack + king + jack = 4.5 in fits, 0.5 in is left beside the second window's jack
  const wall = { id: "A", length: 144, openings: [win(30, { label: "w1" }), win(71, { label: "w2" })] };
  plan.walls = [wall];
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, wall);
  assert.deepEqual(w.members.filter((m) => m.kind === "king").map((m) => m.x).sort((a, b) => a - b), [27, 67.5, 108.5]);
  assert.equal(w.members.filter((m) => /shared king/.test(m.label)).length, 1);
  assert.ok(w.notes.some((n) => /share 1 king/.test(n)));
  assert.deepEqual(verifyWall(w, wall), []);
  // exactly 4.5 in: no sliver
  const tight = { id: "B", length: 144, openings: [win(30, { label: "a" }), win(70.5, { label: "b" })] };
  plan.walls = [tight];
  assert.deepEqual(validatePlan(plan), []);
  assert.deepEqual(verifyWall(layoutWall(plan, tight), tight), []);
  // 3 in: no room for a king between the jacks
  const mull = { id: "C", length: 144, openings: [win(30), win(69)] };
  plan.walls = [mull];
  assert.ok(validatePlan(plan).some((e) => /too narrow to share kings.*4-1\/2/.test(e)));
});

test("an opening near a wall end uses the end stud as its king", () => {
  const plan = base();
  // jack (1.5) + end stud (1.5) = 3 in minimum; a 5 in offset leaves a 3.5 in strip, one king short
  plan.walls = [{ id: "N", length: 120, openings: [{ kind: "door", offset: 3, width: 30, height: 82.5, header: "2x10" }] }];
  assert.deepEqual(validatePlan(plan), []);
  const r = takeoff(plan);
  const w = r.walls[0];
  assert.equal(w.members.filter((m) => m.kind === "king").length, 1);
  assert.ok(w.notes.some((n) => /end stud serves as its king/.test(n)));
  assert.deepEqual(verifyWall(w, plan.walls[0]), []);
  // right end too, and a 2-king opening keeping the king that fits
  const e = layoutWall(plan, { id: "E", length: 120, openings: [{ kind: "window", label: "R", offset: 120 - 3 - 36, width: 36, height: 40, header: "2x10", kings: 2 }, { kind: "window", label: "M", offset: 20, width: 36, height: 40, header: "2x10", kings: 2 }] });
  assert.equal(e.members.filter((m) => m.kind === "king").length, 6);
  assert.deepEqual(verifyWall(e, { id: "E", length: 120, openings: [{ kind: "window", label: "R", offset: 81, width: 36, height: 40, header: "2x10", kings: 2 }, { kind: "window", label: "M", offset: 20, width: 36, height: 40, header: "2x10", kings: 2 }] }), []);
  plan.walls[0].openings[0].offset = 2.9;
  assert.ok(validatePlan(plan).some((e) => /jacks must clear the end stud/.test(e)));
});

test("blocking: stagger alternates bays above and below the row line, and fire blocking still holds 10 ft", () => {
  const plan = { ...base(), studLength: 140.625, blocking: { fire: true, stagger: true } };
  const wall = { id: "A", length: 240, stud: "2x4", openings: [] };
  plan.walls = [wall];
  const w = layoutWall(plan, wall);
  const bl = w.members.filter((m) => m.kind === "blocking");
  assert.ok(bl.length >= 2);
  const mid = 1.5 + 140.625 / 2 - 0.75;
  assert.deepEqual(verifyWall(w, wall), []);
  const offs = new Set(bl.map((m) => Math.round((m.y - mid) * 1000) / 1000));
  assert.ok(offs.has(1.5) && offs.has(-1.5) && offs.size === 2);
  const flat = layoutWall({ ...plan, blocking: { fire: true } }, wall).members.filter((m) => m.kind === "blocking");
  assert.equal(bl.length, flat.length);
  // a 10 ft run limit: the worst staggered gap between plate, rows and plate stays within 120 in
  const ys = [...new Set(bl.map((m) => m.y))].sort((a, b) => a - b);
  assert.ok(ys[0] - 1.5 <= 120 && (plan.studLength + 3) - (ys[ys.length - 1] + 1.5) <= 120);
});

test("sheathing: a gable wall joint over a wide opening gets a nailer note with a length, and the wall still checks", () => {
  const plan = { ...base(), studSpacing: 24, walls: [{ id: "G", length: 240, stud: "2x4", corner: false, gable: { pitch: 6, peak: 120 }, openings: [{ kind: "window", offset: 30, width: 120, height: 48, header: "2x10", headerHeight: 80 }] }] };
  const r = takeoff(plan);
  assert.ok(r.ok, JSON.stringify(r.errors));
  const s = sheathe({ ...plan, sheathing: defaultSheathing() }, r);
  assert.ok(s.ok, JSON.stringify(s.errors));
  assert.ok(s.gables, "gable order present");
  assert.ok(!s.notes.some((n) => n.includes("sheathe it by hand")), s.notes.join("\n"));
  const note = s.notes.find((n) => n.startsWith("G: a gable panel joint"));
  assert.ok(note, s.notes.join("\n"));
  assert.match(note, /nailer about [\d' -]+/);
  assert.deepEqual(s.gables.walls[0].check, []);
});

test("sheathing: gable nailers join the nailer lumber order and the cut list", () => {
  const plan = { ...base(), studSpacing: 24, walls: [{ id: "G", length: 240, stud: "2x4", corner: false, gable: { pitch: 6, peak: 120 }, openings: [{ kind: "window", offset: 30, width: 120, height: 48, header: "2x10", headerHeight: 80 }] }] };
  const r = takeoff(plan);
  const s = sheathe({ ...plan, sheathing: defaultSheathing() }, r);
  const pieces = s.gables.walls[0].nailerPieces;
  assert.ok(pieces.length > 0 && pieces.every((p) => p.length > 0 && p.size === "2x4"));
  const qty = s.nailerLumber.cuts.filter((c) => c.kind === "nailer").reduce((t, c) => t + c.qty, 0);
  assert.equal(qty, pieces.length);
  assert.equal(nailerCuts(s).reduce((t, c) => t + c.qty, 0), pieces.length);
  assert.ok(s.nailerLumber.orders.length > 0 && s.nailerLumber.cost >= 0);
  assert.ok(s.notes.some((n) => /added to the lumber order/.test(n)));
});

test("takeoff returns an error naming the piece when a header is longer than every board", () => {
  const plan = { ...samplePlan(), walls: [{ id: "G", length: 480, stud: "2x4", corner: true, openings: [{ kind: "door", offset: 24, width: 192, height: 82.5, header: "2x10" }] }] };
  plan.stock = plan.stock.filter((s) => s.size !== "2x10" || s.length <= 192);
  const r = takeoff(plan);
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /longer than the longest/);
});

test("horizontal sheets: every course joint is backed by joint blocks, also with staggered blocking rows and an opening", () => {
  const plan = { ...tallPlan(240, 140, [{ kind: "window", label: "W", offset: 100, width: 36, height: 30, header: "2x10", headerHeight: 60 }]), blocking: { rows: 1, stagger: true } };
  const r = takeoff(plan);
  assert.ok(r.ok, JSON.stringify(r.errors));
  const sheets = [{ label: "4x8", width: 48, length: 96, price: 1 }];
  const s = sheathe({ ...plan, sheathing: { ...defaultSheathing(), orientation: "horizontal", sheets } }, r);
  assert.ok(s.ok, JSON.stringify(s.errors));
  const w = s.walls[0];
  assert.deepEqual(w.check, []);
  assert.ok(s.jointYs.length >= 1);
  // staggered blocks sit 1.5 in off their row line, so none counts as backing a joint: all joint bays get their own block
  for (const y of s.jointYs) {
    const { blocks } = jointBlocking(r.walls[0], plan.walls[0].openings, plan, y);
    assert.ok(blocks.length > 0);
    assert.ok(blocks.every((b) => b.size === "2x4" && b.length >= 1));
  }
  assert.equal(nailerCuts(s).filter((c) => c.kind === "sheathing joint block").reduce((t, c) => t + c.qty, 0), w.jointBlocks.length);
});

test("hostile plans are refused with a reason, not silently framed or thrown on", () => {
  const bad = (edit) => { const p = samplePlan(); edit(p.walls[0]); return takeoff(p); };
  for (const jacks of [-3, 1.5, 99]) {
    const r = bad((w) => { w.openings[0].jacks = jacks; });
    assert.ok(r.errors?.some((e) => /jacks must be a whole number/.test(e)), `jacks ${jacks}`);
  }
  for (const plies of [0, 1.5, 1e9]) {
    const r = bad((w) => { w.openings[0].headerPlies = plies; });
    assert.ok(r.errors?.some((e) => /header plies must be a whole number/.test(e)), `plies ${plies}`);
  }
  for (const kings of [-1, 1e9]) {
    const r = bad((w) => { w.openings[0].kings = kings; });
    assert.ok(r.errors?.some((e) => /kings must be a whole number/.test(e)), `kings ${kings}`);
  }
  const r = bad((w) => { w.length = 1e12; });
  assert.ok(r.errors?.some((e) => /at most 12000 inches/.test(e)));
});

test("validatePlan refuses wrong-shaped walls, tees, openings and stock instead of throwing", () => {
  const mk = (f) => { const p = samplePlan(); f(p); return p; };
  const cases = [
    [(p) => { p.walls[0].tees = 5; }, /"tees" must be a list/],
    [(p) => { p.walls[0].openings = [null]; }, /"openings" must be a list of objects/],
    [(p) => { p.walls[0].openings = "x"; }, /"openings" must be a list of objects/],
    [(p) => { p.walls = [null]; }, /Wall number 1 must be an object/],
    [(p) => { p.stock = [null]; }, /"stock" must be a list/],
  ];
  for (const [f, re] of cases) {
    const p = mk(f);
    let r;
    assert.doesNotThrow(() => { r = takeoff(p); });
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => re.test(e)), String(r.errors));
  }
});

test("parseLength reads metric lengths (mm, cm, m)", () => {
  assert.ok(Math.abs(parseLength("2500mm") - 98.4252) < 1e-3);
  assert.ok(Math.abs(parseLength("250 cm") - 98.4252) < 1e-3);
  assert.ok(Math.abs(parseLength("2.5m") - 98.4252) < 1e-3);
  assert.ok(Math.abs(parseLength("2,5 m") - 98.4252) < 1e-3);
  assert.equal(parseLength("8 ft"), 96);
  assert.ok(Number.isNaN(parseLength("5 mm x")));
});

test("backing stud counts must be whole numbers 0 to 6 (1e9 used to hang, -5 and 1.5 were accepted)", () => {
  for (const key of ["cornerExtraStuds", "teeExtraStuds"]) {
    for (const bad of [1e9, -5, 1.5, 7, NaN, "2"]) {
      const p = samplePlan();
      p[key] = bad;
      const r = takeoff(p);
      assert.equal(r.ok, false, `${key}=${bad}`);
      assert.ok(r.errors.some((e) => /whole number from 0 to 6/.test(e)), String(r.errors));
    }
    for (const good of [0, 1, 2, 6]) {
      const p = samplePlan();
      p[key] = good;
      assert.equal(takeoff(p).ok, true, `${key}=${good}`);
    }
  }
});

test("a tee wall inside an opening, or two tees listed on top of each other, is refused", async () => {
  const { takeoff } = await import("./engine.mjs");
  const mk = (tees) => ({
    studSpacing: 16, studLength: 92.625, kerf: 0.125, topPlateLap: 24, defaultHeaderHeight: 82.5,
    stock: [96, 120, 144, 168, 192].map((length) => ({ size: "2x4", length, price: 8 })).concat([{ size: "2x10", length: 96, price: 30 }, { size: "2x10", length: 192, price: 60 }]),
    walls: [{ id: "A", length: 480, stud: "2x4", tees, openings: [{ kind: "door", label: "Entry", offset: 204, width: 38, height: 82.5, header: "2x10" }] }],
  });
  const inside = takeoff(mk([220]));
  assert.equal(inside.ok, false);
  assert.match(inside.errors.join(" "), /tee at 18' 4" falls inside the Entry/);
  const dup = takeoff(mk([100, 100.5]));
  assert.equal(dup.ok, false);
  assert.match(dup.errors.join(" "), /closer than a stud thickness/);
  assert.equal(takeoff(mk([100, 300])).ok, true);
});

test("validatePlan wants real numbers: strings, booleans, null and NaN are refused, not coerced or thrown", () => {
  const plan = (edit) => { const p = samplePlan(); p.walls = [p.walls[0]]; edit(p); return p; };
  for (const [name, edit] of [
    ["studSpacing string", (p) => { p.studSpacing = "16"; }],
    ["topPlateLap true", (p) => { p.topPlateLap = true; }],
    ["kerf null", (p) => { p.kerf = null; }],
    ["defaultHeaderHeight NaN", (p) => { p.defaultHeaderHeight = NaN; }],
    ["defaultHeaderHeight text", (p) => { p.defaultHeaderHeight = "x"; }],
    ["opening offset null", (p) => { p.walls[0].openings[1].offset = null; }],
    ["opening offset text", (p) => { p.walls[0].openings[1].offset = "x"; }],
    ["opening width string", (p) => { p.walls[0].openings[1].width = "72"; }],
  ]) {
    const r = takeoff(plan(edit)); // must not throw
    assert.equal(r.ok, false, name);
    assert.match(r.errors.join(" "), /must be a number of inches/, name);
  }
  assert.equal(takeoff(plan(() => {})).ok, true);
  const noHeader = takeoff(plan((p) => { delete p.defaultHeaderHeight; }));
  assert.equal(noHeader.ok, false);
  assert.match(noHeader.errors.join(" "), /Default header height must be a number/);
});

test("blocking rows must be a whole number 0 to 20 and blocking an object (1e9 rows used to hang the takeoff)", () => {
  const withBlocking = (blocking) => { const p = samplePlan(); p.blocking = blocking; return p; };
  for (const [name, b] of [["1e9", { rows: 1e9 }], ["negative", { rows: -3 }], ["fraction", { rows: 1.5 }], ["string", { rows: "3" }], ["21", { rows: 21 }], ["text", "x"], ["list", [1]]]) {
    const t = Date.now();
    const r = takeoff(withBlocking(b));
    assert.equal(r.ok, false, name);
    assert.match(r.errors.join(" "), /[Bb]locking/, name);
    assert.ok(Date.now() - t < 2000, `${name} refused quickly`);
  }
  for (const b of [undefined, null, {}, { rows: 0 }, { rows: 2, fire: true, stagger: true }, { rows: 20 }]) assert.equal(takeoff(withBlocking(b)).ok, true, JSON.stringify(b));
});

test("a lumber-list board over 1200 in is refused (1e9 used to throw a raw RangeError out of takeoff)", () => {
  const p = samplePlan();
  p.stock = p.stock.map((s) => ({ ...s, length: 1e9 }));
  const r = takeoff(p); // must not throw
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /over 1200 inches/);
  assert.equal(takeoff(samplePlan()).ok, true);
});

test("an opening kind other than window or door, and a door taller than its header height, are refused", () => {
  const withOp = (f) => { const p = samplePlan(); f(p.walls[0].openings[0]); return takeoff(p); };
  const kind = withOp((o) => { o.kind = "garage"; });
  assert.equal(kind.ok, false);
  assert.match(kind.errors.join(" "), /kind must be "window" or "door"/);
  const tall = withOp((o) => { o.height = 500; }); // Entry door: header at 82.5 in, opening 500 in
  assert.equal(tall.ok, false);
  assert.match(tall.errors.join(" "), /below the floor/);
  assert.equal(withOp((o) => { o.height = 82.5; }).ok, true);
  assert.equal(takeoff(samplePlan()).ok, true);
});

test("a non-numeric headerHeight or tee is refused with a reason (headerHeight 'x' used to throw a raw error; a string tee passed by coercion)", () => {
  const p = samplePlan();
  p.walls[0].openings[0].headerHeight = "x";
  const r = takeoff(p); // must not throw
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /headerHeight/);
  const q = samplePlan();
  q.walls[0].tees = ["20"];
  const r2 = takeoff(q);
  assert.equal(r2.ok, false);
  assert.match(r2.errors.join(" "), /tee must be a number/);
  assert.equal(takeoff(samplePlan()).ok, true);
});

test("redteam 2026-11-03: a single-ply header and a four-ply header are accepted, only 0 and 5 are refused", () => {
  const ok = (plies) => { const p = samplePlan(); p.walls[0].openings[0].headerPlies = plies; return validatePlan(p); };
  assert.deepEqual(ok(1).filter((e) => /header plies/.test(e)), []);
  assert.deepEqual(ok(4).filter((e) => /header plies/.test(e)), []);
  assert.ok(ok(5).some((e) => /header plies must be a whole number/.test(e)));
});

test("redteam 2026-11-03: a gable header is checked at the edge of its default jacks, to the eighth of an inch", () => {
  const at = (h) => validatePlan({ ...base(), walls: [{ id: "G", length: 240, gable: { pitch: 6 }, openings: [{ kind: "window", label: "w", offset: 30, width: 30, height: 30, header: "2x8", headerHeight: h }] }] });
  assert.deepEqual(at(101), []); // 1/8 in under the sloped plate at the header's low end
  assert.ok(at(101.5).some((e) => /does not fit under the sloped top plate \(3\/8" too tall/.test(e)));

});

test("a wall id that is not non-empty text is refused (an object id used to pass and print [object Object])", () => {
  for (const bad of [{ a: 1 }, 7, true, "  ", ["x"]]) {
    const p = samplePlan();
    p.walls[0].id = bad;
    const r = takeoff(p);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.match(r.errors.join(" "), /needs a name/);
  }
  assert.equal(takeoff(samplePlan()).ok, true);
});

test("a wall marked bearing:false frames one header ply per opening, and says so", async () => {
  const { layoutWall, samplePlan } = await import("./engine.mjs");
  const mk = (bearing) => {
    const plan = samplePlan();
    const wall = { id: "P", stud: "2x4", length: 144, ...(bearing === undefined ? {} : { bearing }), openings: [{ kind: "door", label: "D", offset: 48, width: 32, height: 80, header: "2x6" }] };
    return { plan, ...layoutWall(plan, wall) };
  };
  const plies = (r) => r.members.filter((m) => m.kind === "header").length;
  assert.equal(plies(mk(undefined)), 2);
  assert.equal(plies(mk(true)), 2);
  const nb = mk(false);
  assert.equal(plies(nb), 1);
  assert.ok(nb.notes.some((n) => /single-ply headers/.test(n) && /D/.test(n)));
  assert.ok(!mk(undefined).notes.some((n) => /single-ply/.test(n)));
});

test("a single-slope (shed) wall: peak at the wall end, one sloped plate run, studs rise to 4:12 x 192 in = 64 in, layout verifies", () => {
  const plan = { ...base(), walls: [{ id: "S", length: 192, gable: { pitch: 4, peak: 192 } }] };
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, plan.walls[0]);
  assert.deepEqual(verifyWall(w, plan.walls[0]), []);
  assert.equal(w.gable.peakRise, 64);
  const tall = Math.max(...w.members.filter((m) => m.kind === "stud").map((m) => m.h));
  assert.equal(tall, plan.studLength + 64); // end stud at the high end reaches the full rise
  // top plate lies along one slope: total length = run x sqrt(1 + (4/12)^2) = 192 x 1.0540
  const top = w.members.filter((m) => m.kind === "plate" && m.label === "top plate").reduce((s, m) => s + m.length, 0);
  assert.ok(Math.abs(top - 192 * Math.sqrt(1 + 1 / 9)) < 1e-6);
  assert.ok(w.members.every((m) => Number.isFinite(m.x + m.y + m.w + m.h + m.length)));
});

test("a gable peak between 'clear of the end studs' and the wall end is still refused", () => {
  const plan = { ...base(), walls: [{ id: "S", length: 192, gable: { pitch: 4, peak: 190 } }] };
  assert.ok(validatePlan(plan).length > 0);
});

test("a wall's own studLength (9 ft beside 8 ft) sets that wall's studs and height, and the layout self-check stays clean", () => {
  const plan = samplePlan();
  const base = takeoff(plan);
  plan.walls[0].studLength = PRECUT["9ft"];
  const r = takeoff(plan);
  assert.equal(r.ok, true);
  const front = r.walls.find((w) => w.id === "Front");
  const right = r.walls.find((w) => w.id === "Right");
  // bottom plate + studs + two top plates: 1.5 + 104.625 + 3
  assert.equal(front.height, 1.5 + PRECUT["9ft"] + 3);
  assert.equal(right.height, base.walls.find((w) => w.id === "Right").height);
  assert.ok(front.members.filter((m) => m.kind === "stud").every((m) => m.h === PRECUT["9ft"]));
  assert.ok(right.members.filter((m) => m.kind === "stud").every((m) => m.h === PRECUT["8ft"]));
  // a longer stud on one wall changes the order
  assert.notEqual(JSON.stringify(r.cuts), JSON.stringify(base.cuts));
  // out-of-range and non-numeric values are refused with the wall named
  plan.walls[0].studLength = 10;
  assert.match(takeoff(plan).errors.join(" "), /Front: stud length must be between 24 and 240/);
  plan.walls[0].studLength = "9ft";
  assert.match(takeoff(plan).errors.join(" "), /Front: "studLength" must be a number/);
});

test("typed cull allowance adds whole spare boards per order line, apart from the layout order", () => {
  const plan = samplePlan();
  const none = takeoff(plan);
  assert.deepEqual(none.culls, []);
  assert.equal(none.summary.cullBoards, undefined);
  const r = takeoff({ ...plan, culls: { pct: 0.05, bySize: { "2x6": 0.1 } } });
  assert.ok(r.ok);
  assert.equal(r.summary.cost, none.summary.cost, "layout order cost is unchanged");
  assert.equal(r.summary.bound, none.summary.bound);
  let boards = 0, cost = 0;
  for (const o of r.orders) for (const l of o.lines) {
    const pct = o.size === "2x6" ? 0.1 : 0.05;
    const want = Math.ceil(l.qty * pct - 1e-9);
    const got = r.culls.find((c) => c.size === o.size && c.length === l.length && c.label === l.label);
    assert.equal(got ? got.qty : 0, want);
    boards += want; cost += want * l.price;
  }
  assert.equal(r.summary.cullBoards, boards);
  assert.ok(Math.abs(r.summary.cullCost - cost) < 1e-9);
  assert.ok(Math.abs(r.summary.costWithCulls - (none.summary.cost + cost)) < 1e-9);
  assert.match(toCsv(r), /^cull,/m);
  assert.doesNotMatch(toCsv(none), /^cull,/m);
});

test("cull allowance refuses rates outside 0 to 50% and non-objects", () => {
  for (const culls of [{ pct: 0.6 }, { pct: -0.1 }, { pct: "5" }, { bySize: { "2x4": 2 } }, [], 5]) {
    const r = takeoff({ ...samplePlan(), culls });
    assert.equal(r.ok, false, JSON.stringify(culls));
  }
  assert.ok(takeoff({ ...samplePlan(), culls: { pct: 0 } }).ok);
});

test("a wall too long for one board with only an opening between its jacks splices the plates over the header", () => {
  const plan = base();
  const wall = { id: "A", length: 245, openings: [{ kind: "window", offset: 28, width: 189, height: 48, sill: 30, header: "2x10" }] };
  const w = layoutWall(plan, wall);
  assert.deepEqual(verifyWall(w, wall), []);
  assert.ok(w.notes.some((n) => /over a header/.test(n)), w.notes.join("; "));
  assert.ok(w.joints.top.length >= 1 && w.joints.cap.length >= 1);
  for (const c of w.joints.cap) for (const t of w.joints.top) assert.ok(Math.abs(c - t) >= plan.topPlateLap - 1e-9);
});

test("a whole-house order (180+ lengths, 900+ pieces, 7 boards) finishes and sits within 1% of its bound", async () => {
  const { optimizeStock } = await import("./engine.mjs");
  let s = 987654321;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const lens = Array.from({ length: 190 }, () => Math.round((8 + r() * 100) * 8) / 8);
  const pieces = Array.from({ length: 950 }, (_, i) => ({ length: lens[Math.floor(r() * lens.length)], qty: 1, ref: `p${i}` }));
  const stock = [96, 104, 116, 120, 144, 192, 240].map((length) => ({ length, price: Math.round(length / 12 * 0.75 * 100) / 100 }));
  const t0 = Date.now();
  const o = optimizeStock(pieces, stock);
  const ms = Date.now() - t0;
  assert.ok(o.bound <= o.cost + 1e-9, "the bound is a floor");
  assert.ok(o.cost <= o.bound * 1.01, `cost ${o.cost} within 1% of bound ${o.bound}`);
  assert.equal(o.bars.reduce((n, b) => n + b.cuts.length, 0), 950, "every piece is cut");
  assert.ok(ms < 30000, `took ${ms} ms`);
});

test("layoutWall, layoutFasteners and layoutInsulation refuse missing plan or result with a plain message", async () => {
  const { layoutWall } = await import("./engine.mjs");
  const { layoutFasteners } = await import("./fasteners.mjs");
  const { layoutInsulation } = await import("./insulation.mjs");
  assert.throws(() => layoutWall({}, null), /layoutWall needs/);
  assert.throws(() => layoutWall(null, {}), /layoutWall needs/);
  assert.throws(() => layoutFasteners({}, {}, {}), /layoutFasteners needs/);
  assert.throws(() => layoutInsulation({}, {}, undefined), /layoutInsulation needs/);
});

test("a door wider than 4 ft on the default jacks and kings gets a note; explicit jacks or a narrow door do not", () => {
  const plan = base();
  const mk = (extra, width = 120) => ({ id: "W", length: 288, openings: [{ kind: "door", label: "Garage", offset: 60, width, height: 82.5, header: "2x12", ...extra }] });
  const wide = layoutWall(plan, mk({}));
  assert.ok(wide.notes.some((n) => /Garage \(120"\) wider than 4 ft.*default 1 jack and 1 king/.test(n)), wide.notes.join("\n"));
  assert.ok(!layoutWall(plan, mk({ jacks: 2 })).notes.some((n) => /wider than 4 ft/.test(n)));
  assert.ok(!layoutWall(plan, mk({ kings: 2 })).notes.some((n) => /wider than 4 ft/.test(n)));
  assert.ok(!layoutWall(plan, mk({}, 36)).notes.some((n) => /wider than 4 ft/.test(n)));
});

// The table is filled on weights / gcd (2026-11-12 perf pass). Pin it against the plain DP on
// the original weights, values and counts both, including caps that are not multiples of the gcd.
function referenceKnapsack(weights, values, bounds, caps) {
  const top = Math.max(...caps);
  const chunks = [];
  weights.forEach((w, i) => {
    let left = Math.min(bounds[i], Math.floor(top / w));
    for (let k = 1; left > 0; k *= 2) {
      const take = Math.min(k, left);
      chunks.push({ i, n: take, w: w * take, v: values[i] * take });
      left -= take;
    }
  });
  const best = new Float64Array(top + 1);
  const keep = chunks.map(() => new Uint8Array(top + 1));
  chunks.forEach((ch, k) => {
    if (ch.v <= 0) return;
    for (let c = top; c >= ch.w; c--) {
      const cand = best[c - ch.w] + ch.v;
      if (cand > best[c] + 1e-12) { best[c] = cand; keep[k][c] = 1; }
    }
  });
  return caps.map((cap) => {
    const counts = new Array(weights.length).fill(0);
    let c = cap;
    for (let k = chunks.length - 1; k >= 0; k--) if (keep[k][c]) { counts[chunks[k].i] += chunks[k].n; c -= chunks[k].w; }
    return { value: best[cap], counts };
  });
}

test("boundedKnapsackMulti on weights with a common factor matches the unscaled table exactly", async () => {
  const { boundedKnapsackMulti } = await import("./engine.mjs");
  let s = 11;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let t = 0; t < 300; t++) {
    const g = 1 + Math.floor(r() * 4);
    const n = 1 + Math.floor(r() * 10);
    const w = Array.from({ length: n }, () => g * (1 + Math.floor(r() * 200)));
    const v = Array.from({ length: n }, () => (r() < 0.1 ? -r() : r() * 3));
    const b = Array.from({ length: n }, () => 1 + Math.floor(r() * 5));
    const caps = Array.from({ length: 1 + Math.floor(r() * 3) }, () => 100 + Math.floor(r() * 1500));
    assert.deepEqual(boundedKnapsackMulti(w, v, b, caps), referenceKnapsack(w, v, b, caps), `case ${t}, gcd ${g}`);
  }
});

test("boundedKnapsackMulti equals one knapsack per capacity", async () => {
  const { boundedKnapsack, boundedKnapsackMulti } = await import("./engine.mjs");
  let s = 42;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let t = 0; t < 20; t++) {
    const n = 3 + Math.floor(r() * 8);
    const w = Array.from({ length: n }, () => 20 + Math.floor(r() * 200));
    const v = Array.from({ length: n }, () => r() * 2);
    const b = Array.from({ length: n }, () => 1 + Math.floor(r() * 4));
    const caps = [300, 500, 900].map((c) => c + Math.floor(r() * 50));
    const multi = boundedKnapsackMulti(w, v, b, caps);
    caps.forEach((cap, k) => {
      const one = boundedKnapsack(w, v, b, cap);
      assert.ok(Math.abs(multi[k].value - one.value) < 1e-9);
      const used = multi[k].counts.reduce((a, c, i) => a + c * w[i], 0);
      assert.ok(used <= cap);
      const val = multi[k].counts.reduce((a, c, i) => a + c * v[i], 0);
      assert.ok(Math.abs(val - multi[k].value) < 1e-9);
    });
  }
});
