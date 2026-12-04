import { test } from "node:test";
import assert from "node:assert/strict";
import {
  runoffDepth, idfIntensity, alternatingBlock, excessIncrements, triangularUH, convolve, hydrograph,
  pondStorage, pondArea, orificeFlow, weirFlow, weirEffectiveLength, outletFlow, route, analyze, parseInput, sampleInput, reportCsv, CFS_HR_PER_INCH_SQMI,
  nrcsCumulativeFraction, nrcsHyetograph, patternOf,
} from "./detention.mjs";
import { NRCS_24H } from "./nrcs-distributions.mjs";

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b} (tol ${tol})`);

test("NRCS runoff equation, by hand (NEH-630 ch. 10 eq. 10-11, TR-55 eq. 2-3)", () => {
  // CN 80: S = 1000/80 - 10 = 2.5 in, Ia = 0.5 in; P = 5 in: Q = 4.5^2 / (4.5 + 2.5) = 2.892857 in
  close(runoffDepth(5, 80), 20.25 / 7, 1e-12);
  // CN 61: S = 6.3934 in, Ia = 1.27869 in; P = 3 in: Q = 1.72131^2 / 8.11475 = 0.365128 in
  const s = 1000 / 61 - 10, ia = 0.2 * s;
  close(runoffDepth(3, 61), (3 - ia) ** 2 / (3 - ia + s), 1e-12);
  close(runoffDepth(3, 61), 0.36513, 1e-5);
  assert.equal(runoffDepth(0.5, 80), 0); // P at Ia
  assert.equal(runoffDepth(0.4, 80), 0); // below Ia
  assert.equal(runoffDepth(2, 100), 2); // impervious: all of it
  assert.ok(runoffDepth(4, 90) > runoffDepth(4, 80));
  assert.throws(() => runoffDepth(1, 0));
  assert.throws(() => runoffDepth(1, 100.5), /curve number/); // S would go negative
});

test("alternating block: total depth from the IDF, peak block at the centre, alternating", () => {
  const idf = { a: 40, b: 10, n: 0.8 };
  const rain = alternatingBlock(idf, 1440, 2);
  assert.equal(rain.length, 720);
  const total = rain.reduce((s, x) => s + x, 0);
  close(total, (40 / 1450 ** 0.8) * 24, 1e-9, "24 h depth = i(1440) x 24 h");
  const imax = rain.indexOf(Math.max(...rain));
  assert.equal(imax, 359);
  // the first block: i(2 min) x 2 min / 60
  close(rain[359], (idfIntensity(2, idf) * 2) / 60, 1e-12);
  // second largest goes right of the peak, third left
  const sorted = [...rain].sort((x, y) => y - x);
  assert.equal(rain[360], sorted[1]);
  assert.equal(rain[358], sorted[2]);
  // depth over the central 60 minutes equals the 60-minute IDF depth
  const mid = rain.slice(359 - 14, 359 + 16).reduce((s, x) => s + x, 0);
  close(mid, idfIntensity(60, idf), 1e-9, "central hour");
  assert.throws(() => alternatingBlock(idf, 100, 3));
});

test("triangular unit hydrograph: NEH-630 ch. 16 peak, and exactly one inch of volume", () => {
  // 1 sq mi, Tc = 1 h, D = 6 min: Tp = 0.05 + 0.6 = 0.65 h, qp = 484 / 0.65 = 744.6 cfs per inch
  const uh = triangularUH(640, 1, 6);
  close(uh.tp, 0.65, 1e-12);
  close(uh.qp, 484 / 0.65, 1e-9);
  close(uh.tb, 0.65 * (2 * 645.3333333) / 484, 1e-6, "Tb about 2.67 Tp");
  const vol = uh.ordinates.reduce((s, x) => s + x, 0) * 0.1;
  close(vol, CFS_HR_PER_INCH_SQMI, 1e-9, "cfs-hours of 1 in over 1 sq mi");
  // 1 in over 1 sq mi: 5280^2 ft2 x 1/12 ft = 2,323,200 ft3, over 3600 s
  close(CFS_HR_PER_INCH_SQMI, (5280 * 5280) / 12 / 3600, 1e-12);
  assert.ok(Math.max(...uh.ordinates) <= uh.qp);
  // a different peak rate factor keeps the volume
  const flat = triangularUH(640, 1, 6, 300);
  close(flat.ordinates.reduce((s, x) => s + x, 0) * 0.1, CFS_HR_PER_INCH_SQMI, 1e-9);
});

test("convolution conserves the runoff volume", () => {
  const rain = alternatingBlock({ a: 60, b: 10, n: 0.8 }, 1440, 2);
  const h = hydrograph({ areaAc: 12, cn: 78, tcHr: 0.3, rain, dtMin: 2 });
  const vol = h.flow.reduce((s, x) => s + x, 0) * 120;
  close(vol, h.volumeFt3, 1e-6 * h.volumeFt3);
  close(h.runoffIn, runoffDepth(rain.reduce((s, x) => s + x, 0), 78), 1e-12);
  const inc = excessIncrements([1, 1, 1], 80);
  close(inc.reduce((s, x) => s + x, 0), runoffDepth(3, 80), 1e-12);
  assert.deepEqual(convolve([1, 2], [1, 1, 1]), [1, 3, 3, 2]);
});

test("basin geometry: prismoidal storage by hand and against the integral of area", () => {
  const pond = { length: 100, width: 60, sideSlope: 3 };
  // 100 x 60 x 2 + 160 x 3 x 4 + 4/3 x 9 x 8 = 12000 + 1920 + 96
  close(pondStorage(2, pond), 14016, 1e-9);
  let sum = 0;
  const n = 4000;
  for (let i = 0; i < n; i++) sum += pondArea(((i + 0.5) * 5) / n, pond) * (5 / n);
  close(pondStorage(5, pond), sum, 1e-6 * sum);
  assert.equal(pondStorage(-1, pond), 0);
});

test("orifice and weir equations, by hand", () => {
  // 6 in orifice, 3 ft of water: 0.6 x 0.19635 x sqrt(2 x 32.174 x 2.75) = 1.5672 cfs
  close(orificeFlow(3, 0.5), 0.6 * (Math.PI * 0.25) / 4 * Math.sqrt(2 * 32.174 * 2.75), 1e-12);
  close(orificeFlow(3, 0.5), 1.5672, 1e-4);
  // continuous at the crown and increasing below it
  close(orificeFlow(0.5, 0.5), orificeFlow(0.5 + 1e-9, 0.5), 1e-6);
  assert.ok(orificeFlow(0.25, 0.5) < orificeFlow(0.4, 0.5));
  assert.equal(orificeFlow(0, 0.5), 0);
  // 4 ft weir, 0.5 ft over the crest: 3.33 x 4 x 0.5^1.5 = 4.7094 cfs
  close(weirFlow(3.5, 3, 4), 3.33 * 4 * 0.5 ** 1.5, 1e-12);
  assert.equal(weirFlow(2.9, 3, 4), 0);
});

test("routing matches the linear reservoir's exact solution", () => {
  // S = A h, O = k S: constant inflow I from empty gives O(t) = I (1 - exp(-k t))
  const A = 10000, k = 1 / 3600, I = 10;
  const inflow = new Array(600).fill(I); // 10 h at 1 min
  const r = route(inflow, 1, (h) => A * h, (h) => k * A * h, { drainSteps: 0 });
  for (const tMin of [30, 120, 300, 600]) {
    // the first step ramps the inflow in from 0 (trapezoidal rule), half a step late
    const exact = I * (1 - Math.exp(-k * (tMin - 0.5) * 60));
    close(r.outflow[tMin], exact, 2e-3, `t = ${tMin} min`);
  }
});

test("routing conserves mass", () => {
  const p = analyze(sampleInput());
  for (const s of p.storms) {
    const dt = p.input.dtMin * 60;
    const vin = s.inflow.reduce((a, x) => a + x, 0) * dt;
    // trapezoidal outflow volume over the routed steps
    let vout = 0;
    for (let i = 1; i < s.outflow.length; i++) vout += ((s.outflow[i - 1] + s.outflow[i]) / 2) * dt;
    const left = pondStorage(s.stage[s.stage.length - 1], p.input);
    // inflow is stepped in by the trapezoid too: its volume is the same sum
    close(vout + left, vin, 2e-3 * vin, s.label);
  }
});

test("routing agrees with an independent RK4 integration of dS/dt = I - O", () => {
  const pond = { length: 80, width: 40, sideSlope: 3 };
  const S = (h) => pondStorage(h, pond);
  const O = (h) => orificeFlow(h, 0.5) + weirFlow(h, 3, 2);
  // smooth inflow: a gamma-shaped hydrograph peaking at 1 h at 20 cfs
  const q = (t) => 20 * (t / 1) ** 3 * Math.exp(3 * (1 - t / 1));
  const dtMin = 0.5, steps = 12 * 120;
  const inflow = Array.from({ length: steps }, (_, i) => q(((i + 1) * dtMin) / 60));
  const r = route(inflow, dtMin, S, O);
  // RK4 on storage, with h(S) found by its own bisection
  const hOf = (s) => { let lo = 0, hi = 50; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (S(m) < s) lo = m; else hi = m; } return lo; };
  const f = (t, s) => q(t / 3600) - O(hOf(s));
  let s = 0, peakO = 0, peakH = 0;
  const hstep = 5;
  for (let t = 0; t < 12 * 3600; t += hstep) {
    const k1 = f(t, s), k2 = f(t + hstep / 2, s + (hstep / 2) * k1), k3 = f(t + hstep / 2, s + (hstep / 2) * k2), k4 = f(t + hstep, s + hstep * k3);
    s += (hstep / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    const h = hOf(s);
    peakH = Math.max(peakH, h);
    peakO = Math.max(peakO, O(h));
  }
  close(r.peakOut, peakO, 0.005 * peakO, "peak outflow");
  close(r.peakStage, peakH, 0.005 * peakH, "peak stage");
});

test("sample design: both peaks held to the pre-development peaks, two stages in order", () => {
  const a = analyze(sampleInput());
  assert.ok(!a.error, a.error);
  const [s2, s100] = a.storms;
  for (const s of a.storms) {
    assert.ok(s.postPeak > s.prePeak, "development raises the peak");
    assert.ok(s.peakOut <= s.allow * (1 + 1e-9), `${s.label} out ${s.peakOut} allow ${s.allow}`);
    assert.ok(s.peakOut >= s.allow * 0.995, `${s.label} uses its allowable`);
    assert.ok(s.allowFromPre);
  }
  close(a.outlet.weirCrestFt, s2.peakStage, 1e-12, "weir crest at the small storm's peak stage");
  assert.ok(s100.peakStage > a.outlet.weirCrestFt);
  close(a.requiredDepthFt, s100.peakStage + 1, 1e-12);
  assert.ok(a.outlet.orificeDiameterIn > 2 && a.outlet.orificeDiameterIn < 12);
  assert.ok(a.outlet.weirLengthFt > 0);
  // storage needed is a fraction of the large storm's runoff volume
  assert.ok(s100.peakStorageFt3 < s100.postVolumeFt3 && s100.peakStorageFt3 > 0.2 * s100.postVolumeFt3);
});

test("more pavement needs a deeper basin; an entered allowable is honoured", () => {
  const base = analyze(sampleInput());
  const more = analyze({ ...sampleInput(), postCN: "92" });
  assert.ok(more.requiredDepthFt > base.requiredDepthFt);
  const tight = analyze({ ...sampleInput(), smallAllow: "0.5" });
  assert.ok(tight.storms[0].peakOut <= 0.5 + 1e-9);
  assert.ok(!tight.storms[0].allowFromPre);
  assert.ok(tight.outlet.orificeDiameterIn < base.outlet.orificeDiameterIn);
});

test("one storm only: no weir", () => {
  const a = analyze({ ...sampleInput(), largeA: "" });
  assert.equal(a.storms.length, 1);
  assert.equal(a.outlet.weirLengthFt, null);
  close(a.requiredDepthFt, a.storms[0].peakStage + 1, 1e-12);
});

test("basin depth covers the highest storm stage, even when the storms are out of order", () => {
  // quality round 108: a "100-year" smaller than the 2-year peaked lower, and
  // the depth was read from that last storm, leaving the 2-year over the top.
  const a = analyze({ ...sampleInput(), largeA: "30" });
  const maxStage = Math.max(...a.storms.map((s) => s.peakStage));
  assert.ok(a.storms[0].peakStage > a.storms[1].peakStage, "the case under test");
  close(a.requiredDepthFt, maxStage + 1, 1e-12);
});

test("input errors come back as messages", () => {
  assert.match(analyze({ ...sampleInput(), areaAc: "x" }).error, /Drainage area/);
  assert.match(analyze({ ...sampleInput(), postCN: "120" }).error, /curve number/);
  assert.match(analyze({ ...sampleInput(), dtMin: "7" }).error, /whole number of time steps/);
});

test("CSV has a row per step and every storm's columns", () => {
  const a = analyze(sampleInput());
  const csv = reportCsv(a).trim().split("\n");
  assert.equal(csv[0].split(",").length, 11);
  assert.ok(csv.length > 720);
  assert.match(csv[0], /100-year outflow cfs/);
});

test("CSV guards storm names against spreadsheet formulas", async () => {
  const { csvCell } = await import("./detention.mjs");
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("-1.5"), "-1.5");
  const a = analyze({ ...sampleInput(), smallLabel: "=cmd" });
  assert.match(reportCsv(a).split("\n")[0], /'=cmd rain in/);
});

test("every bounded field rejects a value just past either limit", () => {
  const limits = {
    areaAc: [0.01, 2000], preCN: [30, 100], preTcHr: [0.05, 24], postCN: [30, 100], postTcHr: [0.05, 24],
    length: [1, 5000], width: [1, 5000], sideSlope: [0, 20], freeboard: [0, 10],
    cd: [0.3, 1], cw: [2, 4], prf: [100, 700],
  };
  // the step is tiny so a limit loosened by any amount lets the value through
  for (const [k, [lo, hi]] of Object.entries(limits)) {
    assert.equal(parseInput({ ...sampleInput(), [k]: String(hi) })[k], hi, `${k} at ${hi}`);
    assert.equal(parseInput({ ...sampleInput(), [k]: String(lo) })[k], lo, `${k} at ${lo}`);
    assert.throws(() => parseInput({ ...sampleInput(), [k]: String(hi + 1e-6 * Math.max(1, hi)) }), /must be between/, `${k} above ${hi}`);
    assert.throws(() => parseInput({ ...sampleInput(), [k]: String(lo - 1e-6 * Math.max(1, Math.abs(lo))) }), /must be between/, `${k} below ${lo}`);
  }
});

test("a required field left blank is an error, not zero", () => {
  // the page shows these as placeholders (3, 10), so a silent 0 would size a
  // vertical-walled basin or a different storm than the visitor sees
  for (const k of ["sideSlope", "smallB", "largeB", "areaAc", "length", "smallN"]) {
    assert.throws(() => parseInput({ ...sampleInput(), [k]: "" }), /enter a number/, k);
    assert.throws(() => parseInput({ ...sampleInput(), [k]: "   " }), /enter a number/, k);
  }
  assert.match(analyze({ ...sampleInput(), sideSlope: "" }).error, /Side slope: enter a number/);
  // optional fields still fall back
  const p = parseInput({ ...sampleInput(), freeboard: "", cd: "", durationHr: "" });
  assert.deepEqual([p.freeboard, p.cd, p.durationHr], [1, 0.6, 24]);
});

test("blank storm names get their own defaults", () => {
  const p = parseInput({ ...sampleInput(), smallLabel: "", largeLabel: "" });
  assert.deepEqual(p.storms.map((s) => s.label), ["Small storm", "Large storm"]);
});

test("an overshoot far below display precision is not flagged as over the allowable", () => {
  // A tiny orifice in a tiny basin: the orifice search clamps at its 0.01 ft
  // floor, so the peak sits exactly where the allowable puts it.
  const base = { ...sampleInput(), largeA: "", length: "5", width: "5", sideSlope: "0", smallAllow: "1e-9" };
  const floor = analyze(base).storms[0].peakOut;
  assert.ok(floor > 0.01, `floor peak ${floor}`);
  const a = analyze({ ...base, smallAllow: String(floor / (1 + 5e-7)) });
  assert.ok(!a.error, a.error);
  assert.ok(!a.findings.some((f) => /over the allowable/.test(f.title)), JSON.stringify(a.findings.map((f) => f.title)));
  // a visible overshoot still is
  const b = analyze({ ...base, smallAllow: String(floor / 1.01) });
  assert.ok(b.findings.some((f) => /over the allowable/.test(f.title)));
});

// --- quality round 108 fixes (2026-11-27) -----------------------------------

test("contracted weir by Francis, by hand: L' = L - 0.2 H for two end contractions", () => {
  // 4 ft weir, 0.5 ft head: L' = 3.9 ft, Q = 3.33 x 3.9 x 0.5^1.5 = 4.5916 cfs (suppressed 4.7093)
  close(weirFlow(3.5, 3, 4, 3.33, 2), 3.33 * 3.9 * 0.5 ** 1.5, 1e-12);
  close(weirFlow(3.5, 3, 4, 3.33, 2), 4.5916, 1e-4);
  close(weirFlow(3.5, 3, 4, 3.33, 0), 4.7093, 1e-4);
  // the example's suppressed-weir case: 0.62 ft weir, 2.27 ft head
  close(weirEffectiveLength(0.62, 2.27), 0.31, 1e-12, "held at L/2 past H = 2.5 L");
  close(weirEffectiveLength(1, 1), 0.8, 1e-12);
  // outletFlow defaults to contracted and honours "suppressed"
  const o = { orificeDiameter: 0, weirCrest: 1, weirLength: 2 };
  close(outletFlow(2, o), 3.33 * 1.8, 1e-12);
  close(outletFlow(2, { ...o, weirType: "suppressed" }), 3.33 * 2, 1e-12);
  // the rating still rises with stage far past the L/2 floor
  let prev = 0;
  for (let h = 1.01; h < 20; h += 0.37) { const q = weirFlow(h, 1, 0.5, 3.33, 2); assert.ok(q > prev, `rising at ${h}`); prev = q; }
});

test("a contracted weir must be longer than a suppressed one for the same allowable", () => {
  const c = analyze(sampleInput()), s = analyze({ ...sampleInput(), weirType: "suppressed" });
  assert.equal(c.outlet.weirType, "contracted");
  assert.ok(c.outlet.weirLengthFt > s.outlet.weirLengthFt + 0.3, `${c.outlet.weirLengthFt} vs ${s.outlet.weirLengthFt}`);
  close(c.storms[1].peakOut, c.storms[1].allow, 1e-3 * c.storms[1].allow);
  assert.match(analyze({ ...sampleInput(), weirType: "broad" }).error, /Weir type/);
  assert.equal(parseInput({ ...sampleInput(), weirType: "" }).weirType, "contracted");
});

test("the weir-head warning fires exactly when H > L/3", () => {
  const title = /Weir head is large/;
  // 200 x 100: H/L about 0.44; 240 x 100: about 0.31, either side of 1/3
  for (const extra of [{}, { length: "200", width: "100" }, { length: "240", width: "100" }, { length: "300", width: "200" }, { largeA: "50" }, { weirType: "suppressed", length: "400", width: "300" }]) {
    const a = analyze({ ...sampleInput(), ...extra });
    assert.ok(!a.error, a.error);
    const head = a.storms[1].peakStage - a.outlet.weirCrestFt;
    const want = a.outlet.weirLengthFt > 0 && head > a.outlet.weirLengthFt / 3;
    assert.equal(a.findings.some((f) => title.test(f.title)), want, JSON.stringify({ extra, head, L: a.outlet.weirLengthFt }));
  }
  assert.ok(analyze(sampleInput()).findings.some((f) => title.test(f.title)), "the example's narrow slot is flagged");
});

test("time-step warning follows NEH-630 ch. 16, D = 0.133 Tc of the developed site", () => {
  const coarse = (x) => analyze({ ...sampleInput(), ...x }).findings.some((f) => /Time step is coarse/.test(f.title));
  // Tc 0.2 h = 12 min: limit 1.6 min
  assert.equal(coarse({ dtMin: "1.5" }), false);
  assert.equal(coarse({ dtMin: "2" }), true);
  // Tc 0.5 h = 30 min: limit 4 min
  assert.equal(coarse({ postTcHr: "0.5", dtMin: "4" }), false);
  assert.equal(coarse({ postTcHr: "0.5", dtMin: "5" }), true);
  assert.equal(analyze(sampleInput()).findings.some((f) => /Time step/.test(f.title)), false, "the example's step is fine");
});

test("small-orifice warning below 3 in, and none for the example", () => {
  const small = (x) => analyze({ ...sampleInput(), ...x }).findings.some((f) => /Small orifice/.test(f.title));
  assert.equal(small({}), false);
  const a = analyze({ ...sampleInput(), smallAllow: "0.1" });
  assert.ok(a.outlet.orificeDiameterIn < 3, String(a.outlet.orificeDiameterIn));
  assert.equal(small({ smallAllow: "0.1" }), true);
  const b = analyze({ ...sampleInput(), smallAllow: "0.6" });
  assert.ok(b.outlet.orificeDiameterIn >= 3 && b.outlet.orificeDiameterIn < 4.6, String(b.outlet.orificeDiameterIn));
  assert.equal(small({ smallAllow: "0.6" }), false);
});

test("an orifice search that hits its bound says the diameter is not a design value", () => {
  const a = analyze({ ...sampleInput(), smallAllow: "20" });
  assert.equal(a.outlet.orificeAtCap, true);
  assert.ok(a.findings.some((f) => /not a design value/.test(f.title)));
  assert.equal(analyze(sampleInput()).outlet.orificeAtCap, false);
});

// --- NRCS 24-hour distributions (quality round 108's open scope gap) -------


test("NRCS tables are the TR-55 (1986) table B-2 ordinates at its tabulated hours", () => {
  // TR-55 Appendix B, table B-2 (Type II column), as transcribed independently
  // in carterjen3ct/flood-erosion-model lookups.py and the SWMM5 example sets
  const typeII = { 2: 0.022, 4: 0.048, 6: 0.080, 8: 0.120, 9: 0.147, 9.5: 0.163, 10: 0.181, 10.5: 0.204, 11: 0.235, 11.5: 0.283, 12: 0.663, 12.5: 0.735, 13: 0.772, 13.5: 0.799, 14: 0.820, 16: 0.880, 20: 0.952, 24: 1 };
  for (const [h, f] of Object.entries(typeII)) assert.ok(Math.abs(nrcsCumulativeFraction("II", Number(h)) - f) < 0.0006, `II at ${h} h`);
  // the shape each type is known by: Type III half the day's rain at noon, Type I's burst at hour 10, IA's at hour 8
  assert.equal(nrcsCumulativeFraction("III", 12), 0.5);
  assert.ok(Math.abs(nrcsCumulativeFraction("III", 12.5) - 0.702) < 0.0006);
  assert.ok(Math.abs(nrcsCumulativeFraction("I", 10) - 0.515) < 0.0006);
  assert.ok(Math.abs(nrcsCumulativeFraction("IA", 8) - 0.425) < 0.0006);
  for (const [t, v] of Object.entries(NRCS_24H)) {
    assert.equal(v.length, 241, t);
    assert.equal(v[0], 0, t);
    assert.equal(v[240], 1, t);
    for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1], `${t} is cumulative at ${i}`);
  }
});

test("NRCS hyetograph conserves the 24-hour depth and lands on the 0.1-hour ordinates", () => {
  for (const type of ["I", "IA", "II", "III"]) {
    for (const dt of [1.5, 3, 6, 15, 60]) {
      const r = nrcsHyetograph(type, 4.2, dt);
      assert.equal(r.length, 1440 / dt);
      assert.ok(Math.abs(r.reduce((s, x) => s + x, 0) - 4.2) < 1e-9, `${type} ${dt}`);
      assert.ok(r.every((x) => x >= 0));
    }
  }
  // 6-minute steps sit on the table: step k ends at ordinate k
  const r6 = nrcsHyetograph("II", 1, 6);
  assert.ok(Math.abs(r6[119] - (NRCS_24H.II[120] - NRCS_24H.II[119])) < 1e-12);
  // 3-minute steps split each 0.1-hour block evenly (linear interpolation)
  const r3 = nrcsHyetograph("II", 1, 3);
  assert.ok(Math.abs(r3[238] - r3[239]) < 1e-12 && Math.abs(r3[238] + r3[239] - r6[119]) < 1e-12);
  // the Type II burst: 11.8 to 11.9 h carries 13.7% of the day's rain (0.43079 -> 0.56786)
  assert.equal(r6.indexOf(Math.max(...r6)), 118);
  assert.ok(Math.abs(r6[118] - 0.13707) < 1e-9);
  assert.throws(() => nrcsHyetograph("II", 1, 7), /divide 24 hours/);
});

test("pattern names: blank is the IDF curve; Type II, ii, SCS 2 all read as II", () => {
  assert.equal(patternOf("", "p"), "idf");
  assert.equal(patternOf(undefined, "p"), "idf");
  for (const s of ["II", "ii", "Type II", "type 2", "SCS II", "NRCS Type II", "2"]) assert.equal(patternOf(s, "p"), "II", s);
  assert.equal(patternOf("1a", "p"), "IA");
  assert.equal(patternOf("Type III", "p"), "III");
  assert.throws(() => patternOf("IV", "p"), /IDF curve or NRCS Type/);
});

const nrcsInput = () => ({ ...sampleInput(), smallPattern: "II", smallDepth: "3.5", smallA: "", smallB: "", smallN: "", largePattern: "II", largeDepth: "8", largeA: "", largeB: "", largeN: "", dtMin: "1.2" });

test("sizing with NRCS Type II storms: runoff by hand, peaks held, depth from the highest stage", () => {
  const a = analyze(nrcsInput());
  assert.equal(a.error, undefined, a.error);
  const [s2, s100] = a.storms;
  assert.equal(s2.pattern, "II");
  assert.ok(Math.abs(s2.depthIn - 3.5) < 1e-9 && Math.abs(s100.depthIn - 8) < 1e-9);
  // TR-55 eq. 2-3/2-4 by hand: CN 85, S = 1.7647, Ia = 0.3529, Q(3.5) = 3.1471^2 / 4.9118 = 2.0164 in
  assert.ok(Math.abs(s2.postRunoffIn - 2.0164) < 1e-3, s2.postRunoffIn);
  // CN 61, S = 6.3934, Ia = 1.2787, Q(8) = 6.7213^2 / 13.1148 = 3.4447 in
  assert.ok(Math.abs(s100.preRunoffIn - 3.4447) < 1e-3, s100.preRunoffIn);
  for (const s of a.storms) assert.ok(s.peakOut <= s.allow * (1 + 1e-6), s.label);
  assert.ok(Math.abs(a.requiredDepthFt - (Math.max(s2.peakStage, s100.peakStage) + 1)) < 1e-9);
  // the developed peak arrives just after the noon burst
  const tPeak = s100.inflow.indexOf(s100.postPeak) * 1.2 / 60;
  assert.ok(tPeak > 11.9 && tPeak < 12.4, tPeak);
  // independent check: TR-55 (1986) chapter 4 graphical peak, log qu = C0 + C1 log Tc + C2 (log Tc)^2 with
  // table 4-1's Type II coefficients at Ia/P 0.10 and 0.15 (also in USEPA/opp-efed-sam Tables/tr_55.csv);
  // Ia/P = 0.1008, Tc 0.2 h: qu = 799.5 csm/in, qp = 799.5 x 5/640 x 2.0164 = 12.59 cfs. The triangular
  // unit hydrograph runs a little above it.
  const lt = Math.log10(0.2), qu10 = 10 ** (2.55323 - 0.61512 * lt - 0.16403 * lt * lt), qu15 = 10 ** (2.53125 - 0.61698 * lt - 0.15217 * lt * lt);
  const ia = 0.2 * (1000 / 85 - 10), qu = qu10 + (qu15 - qu10) * (ia / 3.5 - 0.1) / 0.05;
  const tr55 = qu * (5 / 640) * s2.postRunoffIn;
  assert.ok(Math.abs(tr55 - 12.59) < 0.01, tr55);
  assert.ok(s2.postPeak > tr55 && s2.postPeak < tr55 * 1.1, `${s2.postPeak} vs TR-55 ${tr55}`);
  // the CSV carries the NRCS rain
  assert.match(reportCsv(a).split("\n")[0], /2-year rain in/);
});

test("NRCS storms: a 24-hour duration and a depth are required, and one storm can be IDF", () => {
  assert.match(analyze({ ...nrcsInput(), durationHr: "6" }).error, /lasts 24 hours/);
  assert.match(analyze({ ...nrcsInput(), smallDepth: "" }).error, /24-hour rainfall depth: enter a number/);
  assert.match(analyze({ ...nrcsInput(), smallPattern: "Type V" }).error, /rainfall pattern/);
  // a blank large depth drops the large storm, as a blank large a does for IDF
  assert.equal(analyze({ ...nrcsInput(), largeDepth: "" }).storms.length, 1);
  const mixed = analyze({ ...nrcsInput(), largePattern: "idf", largeA: "85", largeB: "10", largeN: "0.8" });
  assert.equal(mixed.error, undefined);
  assert.deepEqual(mixed.storms.map((s) => s.pattern), ["II", "idf"]);
  // the default example is unchanged: both storms from the IDF curve
  assert.deepEqual(analyze(sampleInput()).storms.map((s) => s.pattern), ["idf", "idf"]);
});

test("peakOnly routing returns the full route's peak outflow exactly", () => {
  // The sizing searches route with peakOnly, which stops one step after the
  // inflow ends; the peak must be the one the full drain would report.
  const p = parseInput(sampleInput());
  let checked = 0;
  for (const [length, width] of [[100, 60], [400, 300]]) {
    const S = (h) => pondStorage(h, { length, width, sideSlope: p.sideSlope });
    for (const pattern of ["idf", "II"]) {
      const rain = pattern === "idf" ? alternatingBlock(p.storms[1].idf, p.durationHr * 60, p.dtMin) : nrcsHyetograph("II", 6, p.dtMin);
      const inflow = hydrograph({ areaAc: p.areaAc, cn: p.postCN, tcHr: p.postTcHr, rain, dtMin: p.dtMin }).flow;
      for (const d of [0.05, 1.2]) {
        for (const [crest, L] of [[Infinity, 0], [1, 2], [2.5, 20]]) {
          {
            const weirType = checked % 2 ? "suppressed" : "contracted";
            const o = (h) => outletFlow(h, { orificeDiameter: d, weirCrest: crest, weirLength: L, cd: 0.6, cw: 3.33, weirType });
            const full = route(inflow, p.dtMin, S, o);
            assert.equal(route(inflow, p.dtMin, S, o, { peakOnly: true }).peakOut, full.peakOut, JSON.stringify({ length, width, pattern, d, crest, L, weirType }));
            checked++;
          }
        }
      }
    }
  }
  assert.equal(checked, 24);
});

// The routing before 2026-12-04, kept verbatim as the reference: every stage
// bisection evaluated outflow(x), and no route stopped early.
function routeReference(inflow, dtMin, storage, outflow, { maxStage = 1e4, drainSteps = 20000 } = {}) {
  const dt = dtMin * 60;
  const stages = [0], outs = [0];
  let h = 0, o = 0, s = 0, peakOut = 0, peakStage = 0;
  const total = inflow.length + drainSteps;
  let prevIn = 0;
  for (let k = 0; k < total; k++) {
    const iNow = k < inflow.length ? inflow[k] : 0;
    const rhs = prevIn + iNow + (2 * s) / dt - o;
    let lo = 0, hi = Math.max(1, h * 2);
    const f = (x) => (2 * storage(x)) / dt + outflow(x) - rhs;
    while (f(hi) < 0) { hi *= 2; if (hi > maxStage) break; }
    for (let it = 0; it < 80; it++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < 0) { if (lo === mid) break; lo = mid; } else { if (hi === mid) break; hi = mid; }
    }
    h = rhs <= 0 ? 0 : (lo + hi) / 2;
    s = storage(h);
    o = outflow(h);
    prevIn = iNow;
    stages.push(h);
    outs.push(o);
    if (o > peakOut) peakOut = o;
    if (h > peakStage) peakStage = h;
    if (k >= inflow.length && o < peakOut * 1e-3 && s < storage(peakStage) * 1e-3) break;
  }
  return { stage: stages, outflow: outs, peakOut, peakStage, peakStorage: storage(peakStage) };
}

test("routing skips outflow(x) where storage alone settles the sign, with every stage unchanged", () => {
  const p = parseInput(sampleInput());
  let checked = 0;
  for (const [length, width, sideSlope] of [[100, 60, 3], [400, 300, 0], [30, 20, 4]]) {
    const S = (h) => pondStorage(h, { length, width, sideSlope });
    for (const pattern of ["idf", "II"]) {
      const rain = pattern === "idf" ? alternatingBlock(p.storms[1].idf, p.durationHr * 60, p.dtMin) : nrcsHyetograph("II", 6, p.dtMin);
      const inflow = hydrograph({ areaAc: p.areaAc, cn: p.postCN, tcHr: p.postTcHr, rain, dtMin: p.dtMin }).flow;
      for (const [d, crest, L, weirType] of [[0.05, Infinity, 0, "contracted"], [1.2, 1, 2, "suppressed"], [0.4, 2.5, 20, "contracted"]]) {
        const o = (h) => outletFlow(h, { orificeDiameter: d, weirCrest: crest, weirLength: L, cd: 0.6, cw: 3.33, weirType });
        assert.deepEqual(route(inflow, p.dtMin, S, o), routeReference(inflow, p.dtMin, S, o), JSON.stringify({ length, width, sideSlope, pattern, d, crest, L }));
        checked++;
      }
    }
  }
  assert.equal(checked, 18);
});

test("stopAbove: a peak at or under the target is exact, one over it stays over", () => {
  const p = parseInput(sampleInput());
  const S = (h) => pondStorage(h, { length: p.length, width: p.width, sideSlope: p.sideSlope });
  const rain = alternatingBlock(p.storms[1].idf, p.durationHr * 60, p.dtMin);
  const inflow = hydrograph({ areaAc: p.areaAc, cn: p.postCN, tcHr: p.postTcHr, rain, dtMin: p.dtMin }).flow;
  const o = (h) => outletFlow(h, { orificeDiameter: 0.5, weirCrest: Infinity, weirLength: 0, cd: 0.6 });
  const peak = route(inflow, p.dtMin, S, o, { peakOnly: true }).peakOut;
  for (const target of [peak * 0.5, peak * (1 - 1e-12), peak, peak * 1.5]) {
    const got = route(inflow, p.dtMin, S, o, { peakOnly: true, stopAbove: target }).peakOut;
    assert.equal(got < target, peak < target, String(target));
    assert.equal(got <= target, peak <= target, String(target));
    if (peak <= target) assert.equal(got, peak);
  }
});
