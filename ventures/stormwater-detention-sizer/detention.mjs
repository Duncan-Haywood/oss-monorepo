// Stormwater detention pond sizer: NRCS curve-number runoff, the NRCS
// triangular unit hydrograph, level-pool (storage-indication) routing and a
// two-stage outlet (low orifice, upper weir) sized so the post-development
// peak outflow does not exceed the pre-development peak for each storm.
//
// US customary units throughout: acres, inches of rain, feet of stage,
// cubic feet of storage, cubic feet per second of flow, minutes for the
// time step and hours for times of concentration.
//
// Sources (named in README "Spec sources"):
// - Runoff depth: USDA NRCS, National Engineering Handbook Part 630,
//   Chapter 10, eq. 10-11 (Q = (P - Ia)^2 / (P - Ia + S), S = 1000/CN - 10,
//   Ia = 0.2 S), the same equation as TR-55 (1986) eq. 2-3/2-4.
// - Unit hydrograph: NEH-630 Chapter 16, the triangular unit hydrograph,
//   qp = PRF * A * Q / Tp with PRF 484, Tp = D/2 + 0.6 Tc (lag = 0.6 Tc).
// - Design storm, either: an alternating-block hyetograph from an
//   intensity-duration curve i = a / (t + b)^n (Chow, Maidment and Mays,
//   Applied Hydrology, 1988, section 14.4); or a 24-hour depth spread by an
//   NRCS Type I, IA, II or III 24-hour distribution (NEH-630 chapter 4; the
//   0.1-hour WinTR-20 tables in nrcs-distributions.mjs), interpolated linearly
//   between ordinates as WinTR-20 does for other time steps.
// - Routing: storage-indication (modified Puls) level-pool routing, same
//   book, section 8.2.
// - Orifice Q = Cd A sqrt(2 g h); sharp-crested rectangular weir
//   Q = Cw L' H^1.5 with Cw = 3.33 (US units), Francis's formula. By default
//   the weir is contracted (a notch or riser slot narrower than the box it
//   sits in), with L' = L - 0.1 n H for n = 2 end contractions; "suppressed"
//   (crest as wide as its channel) uses L' = L. Francis fitted heads well under
//   the crest length, L >= 3H being the usual limit (Brater and King, Handbook
//   of Hydraulics), and the sizer warns past it.
//
// Pure functions; no clocks or randomness, and the only import is the NRCS table, so the page, the CLI and
// the tests all compute the same numbers.

import { NRCS_24H, NRCS_STEP_HR } from "./nrcs-distributions.mjs";

export const G = 32.174; // ft/s^2
export const CFS_HR_PER_INCH_SQMI = 2323200 / 3600; // 1 in over 1 sq mi, in cfs-hours (645.33)
export const ACRES_PER_SQMI = 640;
const FT3_PER_ACRE_IN = 43560 / 12;

// --- runoff -------------------------------------------------------------

// Cumulative direct runoff depth (in) for cumulative rainfall p (in).
export function runoffDepth(p, cn, iaRatio = 0.2) {
  if (!(cn > 0 && cn <= 100)) throw new Error("curve number must be in (0, 100]");
  if (cn === 100) return Math.max(0, p);
  const s = 1000 / cn - 10;
  const ia = iaRatio * s;
  if (p <= ia) return 0;
  return (p - ia) ** 2 / (p - ia + s);
}

// --- design storm ---------------------------------------------------------

// Average intensity (in/hr) over a duration t (minutes) from i = a/(t+b)^n.
export function idfIntensity(tMin, { a, b, n }) {
  return a / (tMin + b) ** n;
}

// Alternating-block hyetograph: incremental depths (in) per step of dtMin,
// over durationMin, with the largest block at the centre and the rest placed
// alternately right and left of it.
export function alternatingBlock(idf, durationMin, dtMin) {
  const steps = Math.round(durationMin / dtMin);
  if (steps < 1 || Math.abs(steps * dtMin - durationMin) > 1e-9 * durationMin) {
    throw new Error("storm duration must be a whole number of time steps");
  }
  const cum = (k) => (k === 0 ? 0 : (idfIntensity(k * dtMin, idf) * k * dtMin) / 60);
  const blocks = [];
  for (let k = 1; k <= steps; k++) blocks.push(cum(k) - cum(k - 1));
  // blocks are already in decreasing order for any decreasing IDF curve; sort to be safe
  const sorted = [...blocks].sort((x, y) => y - x);
  const out = new Array(steps).fill(0);
  const centre = Math.floor((steps - 1) / 2);
  out[centre] = sorted[0];
  let left = centre - 1, right = centre + 1;
  for (let j = 1; j < steps; j++) {
    if ((j % 2 === 1 && right < steps) || left < 0) out[right++] = sorted[j];
    else out[left--] = sorted[j];
  }
  return out;
}

export const NRCS_TYPES = Object.keys(NRCS_24H); // I, IA, II, III

// Cumulative fraction of the 24-hour depth at tHr hours, linear between the
// 0.1-hour ordinates.
export function nrcsCumulativeFraction(type, tHr) {
  const table = NRCS_24H[type];
  if (!table) throw new Error(`NRCS distribution must be one of ${NRCS_TYPES.join(", ")}`);
  if (tHr <= 0) return 0;
  const x = tHr / NRCS_STEP_HR;
  if (x >= table.length - 1) return 1;
  const i = Math.floor(x + 1e-9);
  const f = Math.max(0, x - i);
  return f < 1e-9 ? table[i] : table[i] + (table[i + 1] - table[i]) * f;
}

// Incremental depths (in) per step of dtMin for a 24-hour storm of depthIn
// inches with an NRCS distribution; they sum to depthIn exactly.
export function nrcsHyetograph(type, depthIn, dtMin) {
  const steps = Math.round(1440 / dtMin);
  if (steps < 1 || Math.abs(steps * dtMin - 1440) > 1e-6) throw new Error("time step must divide 24 hours");
  const out = [];
  let prev = 0;
  for (let k = 1; k <= steps; k++) {
    const c = k === steps ? 1 : nrcsCumulativeFraction(type, (k * dtMin) / 60);
    out.push((c - prev) * depthIn);
    prev = c;
  }
  return out;
}

// Incremental runoff depths (in) per step from incremental rainfall.
export function excessIncrements(rain, cn, iaRatio = 0.2) {
  let p = 0, q = 0;
  return rain.map((dp) => {
    p += dp;
    const qNew = runoffDepth(p, cn, iaRatio);
    const dq = qNew - q;
    q = qNew;
    return dq;
  });
}

// --- unit hydrograph --------------------------------------------------------

// Ordinates (cfs per inch of excess) of the NRCS triangular unit hydrograph
// for a step of dtMin, each the mean of the triangle over its step so the
// ordinates conserve exactly 1 inch over the area.
export function triangularUH(areaAc, tcHr, dtMin, prf = 484) {
  const dt = dtMin / 60;
  const aSqmi = areaAc / ACRES_PER_SQMI;
  const tp = dt / 2 + 0.6 * tcHr;
  const qp = (prf * aSqmi) / tp; // cfs per inch
  const tb = (2 * CFS_HR_PER_INCH_SQMI * aSqmi) / qp; // base from the volume of 1 inch
  // integral of the triangle from 0 to t
  const F = (t) => {
    if (t <= 0) return 0;
    if (t <= tp) return (qp * t * t) / (2 * tp);
    if (t >= tb) return (qp * tb) / 2;
    const r = tb - t;
    return (qp * tb) / 2 - (qp * r * r) / (2 * (tb - tp));
  };
  const n = Math.ceil(tb / dt);
  const u = [];
  for (let j = 0; j < n; j++) u.push((F((j + 1) * dt) - F(j * dt)) / dt);
  return { ordinates: u, tp, qp, tb };
}

// Discrete convolution: step-mean flow (cfs) from excess increments (in).
export function convolve(excess, uh) {
  const out = new Array(excess.length + uh.length - 1).fill(0);
  for (let m = 0; m < excess.length; m++) {
    const e = excess[m];
    if (e === 0) continue;
    for (let j = 0; j < uh.length; j++) out[m + j] += e * uh[j];
  }
  return out;
}

export function hydrograph({ areaAc, cn, tcHr, rain, dtMin, prf = 484, iaRatio = 0.2 }) {
  const excess = excessIncrements(rain, cn, iaRatio);
  const uh = triangularUH(areaAc, tcHr, dtMin, prf);
  const flow = convolve(excess, uh.ordinates);
  const runoffIn = excess.reduce((s, x) => s + x, 0);
  return { flow, runoffIn, volumeFt3: runoffIn * areaAc * FT3_PER_ACRE_IN, peak: Math.max(...flow), uh };
}

// --- pond and outlet ----------------------------------------------------------

// Storage (ft3) at stage h (ft) above the bottom of a rectangular basin with
// a bottom length x width and side slopes z horizontal to 1 vertical: the
// exact prismoidal volume.
export function pondStorage(h, { length, width, sideSlope }) {
  if (h <= 0) return 0;
  const z = sideSlope;
  return length * width * h + (length + width) * z * h * h + (4 / 3) * z * z * h * h * h;
}

export function pondArea(h, { length, width, sideSlope }) {
  const z = sideSlope;
  return (length + 2 * z * h) * (width + 2 * z * h);
}

// Circular orifice with its invert at the pond bottom. Above the crown it is
// an orifice under head to its centre; below the crown the flow is scaled
// as (h/d)^1.5 from the flow at the crown, a weir-like transition that keeps
// the rating continuous and increasing (a simplification named on the page).
export function orificeFlow(h, d, cd = 0.6) {
  if (h <= 0 || d <= 0) return 0;
  const area = (Math.PI * d * d) / 4;
  const full = (hh) => cd * area * Math.sqrt(2 * G * (hh - d / 2));
  if (h >= d) return full(h);
  return full(d) * (h / d) ** 1.5;
}

// Effective crest length of a weir under head H. Contracted (two end
// contractions): L' = L - 0.2 H. Past H = 2.5 L, where L' has fallen to L/2,
// it is held at L/2 so the rating keeps rising with stage (routing needs
// that); such heads are far outside Francis's range and the sizer flags them.
export function weirEffectiveLength(length, head, contractions = 2) {
  if (contractions === 0) return length;
  const reduced = length - 0.1 * contractions * head;
  return Math.max(reduced, length / 2);
}

export function weirFlow(h, crest, length, cw = 3.33, contractions = 0) {
  if (length <= 0 || h <= crest) return 0;
  const head = h - crest;
  return cw * weirEffectiveLength(length, head, contractions) * head ** 1.5;
}

export function weirContractions(type) {
  return type === "suppressed" ? 0 : 2;
}

export function outletFlow(h, outlet) {
  return orificeFlow(h, outlet.orificeDiameter, outlet.cd ?? 0.6) +
    weirFlow(h, outlet.weirCrest ?? Infinity, outlet.weirLength ?? 0, outlet.cw ?? 3.33, weirContractions(outlet.weirType));
}

// outletFlow with everything that does not depend on h worked out once: the
// routing calls the rating tens of thousands of times per route and about 80
// routes per sizing, and building the orifice's closure and area on every call
// was most of a Calculate (docs/history/stormwater-detention-sizer-tests-perf-2026-12-03.md).
// Same operations in the same order, so the same doubles as outletFlow;
// detention.test.mjs pins the two against each other.
export function outletRating(outlet) {
  const d = outlet.orificeDiameter, cd = outlet.cd ?? 0.6;
  const crest = outlet.weirCrest ?? Infinity, length = outlet.weirLength ?? 0, cw = outlet.cw ?? 3.33;
  const contractions = weirContractions(outlet.weirType);
  const cdArea = d > 0 ? cd * ((Math.PI * d * d) / 4) : 0;
  const halfD = d / 2;
  const atCrown = d > 0 ? cdArea * Math.sqrt(2 * G * (d - halfD)) : 0;
  const shrink = 0.1 * contractions, halfL = length / 2;
  return (h) => {
    let q = 0;
    if (h > 0 && d > 0) q = h >= d ? cdArea * Math.sqrt(2 * G * (h - halfD)) : atCrown * (h / d) ** 1.5;
    let w = 0;
    if (!(length <= 0 || h <= crest)) {
      const head = h - crest;
      const eff = contractions === 0 ? length : Math.max(length - shrink * head, halfL);
      w = cw * eff * head ** 1.5;
    }
    return q + w;
  };
}

// --- routing --------------------------------------------------------------------

// Storage-indication routing of a step-mean inflow series. storage(h) and
// outflow(h) must both increase with h. Each step solves
// 2 S(h1)/dt + O(h1) = I0 + I1 + 2 S(h0)/dt - O(h0) for h1 by bisection,
// so there is no rating-table interpolation error. Inflow is continued with
// zeros until the pond has drained to 1/1000 of its peak outflow or a cap.
//
// `peakOnly` returns just { peakOut } and stops one step after the inflow
// ends: from then on the right-hand side is 2 S0/dt - O0, which h0 already
// meets or exceeds, so the stage, and the outflow with it, can only fall.
// The sizing searches read nothing but the peak, and the drain is most of
// the steps (10,000 of 11,000 for a 200 x 100 ft basin), so this is where
// their time went (docs/history/stormwater-detention-sizer-tests-perf-2026-12-01.md;
// detention.test.mjs pins the peak against the full route).
export function route(inflow, dtMin, storage, outflow, { maxStage = 1e4, drainSteps = 20000, peakOnly = false } = {}) {
  const dt = dtMin * 60;
  const stages = [0], outs = [0];
  let h = 0, o = 0, s = 0, peakOut = 0, peakStage = 0;
  const total = inflow.length + drainSteps;
  let prevIn = 0;
  for (let k = 0; k < total; k++) {
    const iNow = k < inflow.length ? inflow[k] : 0;
    const rhs = prevIn + iNow + (2 * s) / dt - o;
    let lo = 0, hi = Math.max(1, h * 2);
    // below(x) is f(x) < 0 for f(x) = 2 S(x)/dt + O(x) - rhs. The outflow is
    // never negative, so once 2 S(x)/dt alone reaches rhs, the rounded sum
    // does too and f(x) < 0 is false: the outflow need not be computed. It is
    // the costly half (a square root and a power), and this skips it for most
    // of the upper half of every bisection, with the same answer to the bit.
    const below = (x) => {
      const a = (2 * storage(x)) / dt;
      return a >= rhs ? false : a + outflow(x) - rhs < 0;
    };
    while (below(hi)) { hi *= 2; if (hi > maxStage) break; }
    for (let it = 0; it < 80; it++) {
      const mid = (lo + hi) / 2;
      // Once an iteration leaves lo and hi as they were, every later one
      // computes the same mid and does the same: stop, the answer is the same.
      if (below(mid)) { if (lo === mid) break; lo = mid; } else { if (hi === mid) break; hi = mid; }
    }
    h = rhs <= 0 ? 0 : (lo + hi) / 2;
    s = storage(h);
    o = outflow(h);
    prevIn = iNow;
    stages.push(h);
    outs.push(o);
    if (o > peakOut) peakOut = o;
    if (h > peakStage) peakStage = h;
    if (peakOnly && k >= inflow.length) return { peakOut };
    if (k >= inflow.length && o < peakOut * 1e-3 && s < storage(peakStage) * 1e-3) break;
  }
  return { stage: stages, outflow: outs, peakOut, peakStage, peakStorage: storage(peakStage) };
}

// --- sizing ---------------------------------------------------------------------

function bisectIncreasing(fn, target, lo, hi, iters = 60) {
  // fn increases with x; returns x with fn(x) ~= target, clamped to [lo, hi].
  if (fn(hi) <= target) return hi;
  if (fn(lo) >= target) return lo;
  for (let i = 0; i < iters; i++) {
    const mid = (lo + hi) / 2;
    if (fn(mid) < target) lo = mid; else hi = mid;
  }
  return lo; // the side that keeps the peak at or under the target
}

function num(x, name, { min = -Infinity, max = Infinity, allowBlank = false, fallback } = {}) {
  // Number("") is 0, so a blank required field would pass as zero wherever 0
  // is in range (side slope, IDF b) while the page shows its placeholder.
  if (x === undefined || x === null || String(x).trim() === "") {
    if (allowBlank) return fallback;
    throw new Error(`${name}: enter a number`);
  }
  const v = Number(String(x).trim());
  if (!Number.isFinite(v)) throw new Error(`${name}: enter a number`);
  if (v < min || v > max) throw new Error(max === Infinity ? `${name}: must be ${min} or more` : `${name}: must be between ${min} and ${max}`);
  return v;
}

export function sampleInput() {
  return {
    areaAc: "5",
    preCN: "61", preTcHr: "0.5",
    postCN: "85", postTcHr: "0.2",
    durationHr: "24", dtMin: "1.5",
    smallLabel: "2-year", smallPattern: "idf", smallA: "40", smallB: "10", smallN: "0.8", smallDepth: "", smallAllow: "",
    largeLabel: "100-year", largePattern: "idf", largeA: "85", largeB: "10", largeN: "0.8", largeDepth: "", largeAllow: "",
    length: "100", width: "60", sideSlope: "3",
    freeboard: "1", cd: "0.6", cw: "3.33", weirType: "contracted", prf: "484",
  };
}

function weirTypeOf(v) {
  const t = v === undefined || v === null || String(v).trim() === "" ? "contracted" : String(v).trim().toLowerCase();
  if (t !== "contracted" && t !== "suppressed") throw new Error("Weir type: contracted or suppressed");
  return t;
}

// "idf" (the default) or an NRCS type; "Type II", "ii" and "2" all read as II.
export function patternOf(v, name) {
  let t = v === undefined || v === null ? "" : String(v).trim().toUpperCase().replace(/^(NRCS|SCS)\s*/, "").replace(/^TYPE\s*/, "");
  if (t === "" || t === "IDF") return "idf";
  t = { "1": "I", "1A": "IA", "2": "II", "3": "III" }[t] ?? t;
  if (!NRCS_TYPES.includes(t)) throw new Error(`${name}: IDF curve or NRCS Type I, IA, II or III`);
  return t;
}

export function parseInput(raw) {
  const x = { ...raw };
  const p = {
    areaAc: num(x.areaAc, "Drainage area", { min: 0.01, max: 2000 }),
    preCN: num(x.preCN, "Pre-development curve number", { min: 30, max: 100 }),
    preTcHr: num(x.preTcHr, "Pre-development time of concentration", { min: 0.05, max: 24 }),
    postCN: num(x.postCN, "Post-development curve number", { min: 30, max: 100 }),
    postTcHr: num(x.postTcHr, "Post-development time of concentration", { min: 0.05, max: 24 }),
    durationHr: num(x.durationHr, "Storm duration", { min: 0.25, max: 72, allowBlank: true, fallback: 24 }),
    dtMin: num(x.dtMin, "Time step", { min: 0.25, max: 30, allowBlank: true, fallback: 1.5 }),
    length: num(x.length, "Basin bottom length", { min: 1, max: 5000 }),
    width: num(x.width, "Basin bottom width", { min: 1, max: 5000 }),
    sideSlope: num(x.sideSlope, "Side slope", { min: 0, max: 20 }),
    freeboard: num(x.freeboard, "Freeboard", { min: 0, max: 10, allowBlank: true, fallback: 1 }),
    cd: num(x.cd, "Orifice coefficient", { min: 0.3, max: 1, allowBlank: true, fallback: 0.6 }),
    cw: num(x.cw, "Weir coefficient", { min: 2, max: 4, allowBlank: true, fallback: 3.33 }),
    prf: num(x.prf, "Peak rate factor", { min: 100, max: 700, allowBlank: true, fallback: 484 }),
    weirType: weirTypeOf(x.weirType),
    storms: [],
  };
  if (Math.abs(Math.round((p.durationHr * 60) / p.dtMin) * p.dtMin - p.durationHr * 60) > 1e-6) {
    throw new Error("Storm duration must be a whole number of time steps");
  }
  const blank = (v) => v === undefined || v === null || String(v).trim() === "";
  for (const key of ["small", "large"]) {
    const Name = key === "small" ? "Small" : "Large";
    const pattern = patternOf(x[`${key}Pattern`], `${Name} storm rainfall pattern`);
    const a = x[`${key}A`];
    if (key === "large" && (pattern === "idf" ? blank(a) : blank(x[`${key}Depth`]))) continue;
    const storm = {
      label: String(x[`${key}Label`] || (key === "small" ? "Small storm" : "Large storm")).slice(0, 40),
      pattern,
      idf: null,
      depthIn: null,
      allow: num(x[`${key}Allow`], `${key} storm allowable outflow`, { min: 0, max: 1e6, allowBlank: true, fallback: null }),
    };
    if (pattern === "idf") {
      storm.idf = {
        a: num(a, `${Name} storm a`, { min: 0.01, max: 10000 }),
        b: num(x[`${key}B`], `${Name} storm b`, { min: 0, max: 200 }),
        n: num(x[`${key}N`], `${Name} storm n`, { min: 0.1, max: 1.5 }),
      };
    } else {
      // NOAA Atlas 14 24-hour depths run from under 1 in to about 30 in
      storm.depthIn = num(x[`${key}Depth`], `${Name} storm 24-hour rainfall depth`, { min: 0.1, max: 40 });
      if (Math.abs(p.durationHr - 24) > 1e-9) {
        throw new Error(`${Name} storm: an NRCS Type ${pattern} storm lasts 24 hours; set the storm duration to 24`);
      }
    }
    p.storms.push(storm);
  }
  return p;
}

// Size a two-stage outlet. The orifice is sized on the first (small) storm
// with no weir; the weir crest sits at the small storm's peak stage, so the
// small storm never reaches it; the weir length is then sized on the second
// (large) storm. Each search keeps the peak outflow at or under the allowable.
export function size(p) {
  const pond = { length: p.length, width: p.width, sideSlope: p.sideSlope };
  const S = (h) => pondStorage(h, pond);
  const findings = [];
  // NEH-630 ch. 16: with Tp = D/2 + 0.6 Tc and Tc + D = 1.7 Tp, the unit
  // duration is D = 0.133 Tc (about 0.2 Tp); use the faster (post) Tc.
  const stepLimit = (0.02 / 0.15) * p.postTcHr * 60;
  if (p.dtMin > stepLimit * (1 + 1e-9)) {
    findings.push({ severity: "medium", title: "Time step is coarse for this site", detail: `NEH-630 chapter 16 takes the unit duration as about 0.133 x Tc (${stepLimit.toFixed(2)} min for the developed site's ${(p.postTcHr * 60).toFixed(0)} min Tc); a ${p.dtMin} min step can misstate the peaks. Use a step of ${stepLimit.toFixed(2)} min or less that divides the storm duration.` });
  }
  const storms = p.storms.map((st) => {
    const rain = st.pattern === "idf" ? alternatingBlock(st.idf, p.durationHr * 60, p.dtMin) : nrcsHyetograph(st.pattern, st.depthIn, p.dtMin);
    const depth = rain.reduce((s, x) => s + x, 0);
    const pre = hydrograph({ areaAc: p.areaAc, cn: p.preCN, tcHr: p.preTcHr, rain, dtMin: p.dtMin, prf: p.prf });
    const post = hydrograph({ areaAc: p.areaAc, cn: p.postCN, tcHr: p.postTcHr, rain, dtMin: p.dtMin, prf: p.prf });
    const allow = st.allow ?? pre.peak;
    return { ...st, rain, depth, pre, post, allow, peakIntensity: Math.max(...rain) / (p.dtMin / 60) };
  });

  const outlet = { orificeDiameter: 0, weirCrest: Infinity, weirLength: 0, cd: p.cd, cw: p.cw, weirType: p.weirType };
  const runWith = (o, st, peakOnly = false) => route(st.post.flow, p.dtMin, S, outletRating(o), { peakOnly });

  // stage 1: orifice on the small storm
  const s1 = storms[0];
  if (s1.post.peak <= s1.allow) {
    findings.push({ severity: "info", title: `No detention needed for the ${s1.label} storm`, detail: `The post-development peak (${s1.post.peak.toFixed(2)} cfs) is already at or under the allowable (${s1.allow.toFixed(2)} cfs).` });
  }
  const peak1 = (d) => runWith({ ...outlet, orificeDiameter: d }, s1, true).peakOut;
  if (s1.allow <= 0) throw new Error("The small storm's allowable outflow is zero: the pre-development site makes no runoff in it. Enter an allowable outflow.");
  const ORIFICE_MAX_FT = 8;
  outlet.orificeDiameter = bisectIncreasing(peak1, s1.allow, 0.01, ORIFICE_MAX_FT, 40);
  const orificeAtCap = outlet.orificeDiameter >= ORIFICE_MAX_FT;
  if (orificeAtCap) {
    findings.push({ severity: "medium", title: "Orifice size is not a design value", detail: `Even a ${ORIFICE_MAX_FT * 12} in orifice keeps the ${s1.label} peak under its allowable, so the search stopped at its upper bound. The ${s1.label} storm does not control the low outlet here: set the orifice from another rule (a water-quality drawdown or the manual's minimum) and treat the weir crest that follows from it as provisional.` });
  }
  const r1 = runWith(outlet, s1);
  s1.routed = r1;
  outlet.weirCrest = r1.peakStage;

  // stage 2: weir on the large storm
  if (storms[1]) {
    const s2 = storms[1];
    const peak2 = (L) => runWith({ ...outlet, weirLength: L }, s2, true).peakOut;
    const orificeOnly = peak2(0);
    if (orificeOnly > s2.allow) {
      outlet.weirLength = 0;
      findings.push({ severity: "high", title: `The orifice alone lets out more than the ${s2.label} allowable`, detail: `With no weir the ${s2.label} outflow peaks at ${orificeOnly.toFixed(2)} cfs against ${s2.allow.toFixed(2)} cfs. A larger basin footprint lowers the stage and the orifice flow with it.` });
    } else {
      // the longest weir that keeps the large-storm peak at the allowable: it
      // releases all that is allowed, so the basin is as shallow as it can be
      outlet.weirLength = bisectIncreasing(peak2, s2.allow, 0, 500, 40);
      if (outlet.weirLength >= 500) findings.push({ severity: "info", title: "Weir length capped at 500 ft", detail: `Even a 500 ft weir keeps the ${s2.label} peak under its allowable; the basin is larger than this storm needs.` });
    }
    s2.routed = runWith(outlet, s2);
    const head = s2.routed.peakStage - outlet.weirCrest;
    if (outlet.weirLength > 0 && head > outlet.weirLength / 3) {
      findings.push({ severity: "medium", title: "Weir head is large for its length", detail: `The ${s2.label} storm runs ${head.toFixed(2)} ft over a ${outlet.weirLength.toFixed(2)} ft crest (H/L ${(head / outlet.weirLength).toFixed(2)}). Francis's formula is fitted for heads up to about a third of the crest length; past that, and once the water tops the riser opening, it acts as an orifice. Check the opening as an orifice, or widen the basin or the weir.` });
    }
  }
  // depth from the highest routed stage of any storm, not the last one: with
  // the storms out of order the last can peak lower (quality round 108)
  const maxStage = Math.max(...storms.map((st) => st.routed.peakStage));
  const requiredDepth = maxStage + p.freeboard;
  const topArea = pondArea(requiredDepth, pond);
  for (const st of storms) {
    const r = st.routed;
    if (r.peakOut > st.allow * (1 + 1e-6) + 1e-9) findings.push({ severity: "high", title: `${st.label} outflow is over the allowable`, detail: `${r.peakOut.toFixed(2)} cfs against ${st.allow.toFixed(2)} cfs.` });
  }
  if (outlet.orificeDiameter < 1 / 12 * 3) {
    findings.push({ severity: "medium", title: "Small orifice", detail: `A ${(outlet.orificeDiameter * 12).toFixed(1)} in orifice clogs easily. Many manuals set a minimum (often 2 to 4 in) and a trash rack; check yours.` });
  }
  return {
    input: p,
    storms: storms.map((st) => ({
      label: st.label, pattern: st.pattern, idf: st.idf, depthIn: st.depth, peakIntensity: st.peakIntensity,
      prePeak: st.pre.peak, preRunoffIn: st.pre.runoffIn, postPeak: st.post.peak, postRunoffIn: st.post.runoffIn,
      postVolumeFt3: st.post.volumeFt3, allow: st.allow, allowFromPre: st.allow === st.pre.peak,
      peakOut: st.routed.peakOut, peakStage: st.routed.peakStage, peakStorageFt3: st.routed.peakStorage,
      rain: st.rain, inflow: st.post.flow, outflow: st.routed.outflow, stage: st.routed.stage, preFlow: st.pre.flow,
    })),
    outlet: { orificeDiameterFt: outlet.orificeDiameter, orificeDiameterIn: outlet.orificeDiameter * 12, orificeAtCap, weirType: p.weirType, weirCrestFt: storms[1] ? outlet.weirCrest : null, weirLengthFt: storms[1] ? outlet.weirLength : null },
    requiredDepthFt: requiredDepth,
    topLengthFt: p.length + 2 * p.sideSlope * requiredDepth,
    topWidthFt: p.width + 2 * p.sideSlope * requiredDepth,
    topAreaFt2: topArea,
    storageAtTopFt3: pondStorage(requiredDepth, pond),
    findings,
  };
}

export function analyze(raw) {
  try {
    return size(parseInput(raw));
  } catch (e) {
    return { error: e.message };
  }
}

// Spreadsheet formula-injection guard: storm names are typed by the visitor.
export function csvCell(c) {
  let s = String(c);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function reportCsv(a) {
  const dt = a.input.dtMin;
  const head = ["minute"];
  for (const s of a.storms) head.push(`${s.label} rain in`, `${s.label} pre cfs`, `${s.label} inflow cfs`, `${s.label} outflow cfs`, `${s.label} stage ft`);
  const n = Math.max(...a.storms.map((s) => Math.max(s.inflow.length, s.outflow.length, s.preFlow.length)));
  const rows = [head.map(csvCell).join(",")];
  const f = (x, d) => (x === undefined ? "" : Number(x).toFixed(d));
  for (let k = 0; k < n; k++) {
    const row = [String(k * dt)];
    // stage and outflow arrays start at time 0 with an extra leading zero; align on step ends
    for (const s of a.storms) row.push(f(s.rain[k], 4), f(s.preFlow[k], 3), f(s.inflow[k], 3), f(s.outflow[k + 1], 3), f(s.stage[k + 1], 3));
    rows.push(row.join(","));
  }
  return rows.join("\n") + "\n";
}
