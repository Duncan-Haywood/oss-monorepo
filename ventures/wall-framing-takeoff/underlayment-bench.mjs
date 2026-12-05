// @ts-check
// How many rolls of roofing underlayment and of ice and water shield does a roof
// really take? Every course rolled out on the 16 rectangular roofs of
// shingle-bench.mjs (four house sizes at four pitches, each as a gable and as a
// hip, 12 in overhang), counted against the usual rule: the roof's area times the
// waste factor, divided by the roll's rated coverage (what roof.mjs orders).
//
// The rolls, all inputs (common sizes, not any one maker's product or instructions):
//   synthetic   48 in x 250 ft (1,000 sq ft of material), 4 in head lap, 6 in end lap
//   #15 felt    36 in x 144 ft (432 sq ft; the rule uses the 400 sq ft "four squares"), 2 in head, 4 in end lap
//   #30 felt    36 in x 72 ft (216 sq ft; the rule uses 200 sq ft), 2 in head, 4 in end lap
//   ice shield  36 in x 66-2/3 ft (200 sq ft), 3 in head lap, 6 in end lap
//
// The layout, on each plane:
//   courses     the first course at the eave edge, each next one up by the roll's width less
//               the head lap, until a course reaches the ridge (the last one is a whole roll
//               width; what runs past the ridge laps over it)
//   length      a gable course runs rake to rake. A hip course is as long as its bottom edge
//               (the longest; the hip ends are cut on the diagonal) plus 6 in at each hip, so
//               it laps over onto the next plane
//   rolls       rolled out in order, plane after plane; a roll's remnant starts the next
//               course, a join inside a course costs one end lap, and a remnant under 24 in is
//               thrown away
//   ice shield  only as many courses up from the eave as it takes to reach 24 in inside the
//               exterior wall, measured level (so (overhang + 24 in) x slope factor up the
//               slope, as roof.mjs reads it); every eave, none on rakes or valleys
//
// Cutting and lapping only. Valleys, dormers, vents, chimneys, crew habits and torn
// rolls are not here.
//
//   node underlayment-bench.mjs     # prints the tables quoted on how-many-rolls-of-underlayment.html
import { pathToFileURL } from "node:url";
import { HOUSES, OVERHANG, PITCHES, planeArea, planes, slopeFactor } from "./shingle-bench.mjs";

export { HOUSES, PITCHES };

/** Roll sizes in inches; `rated` is the sq ft the rule divides by. */
export const ROLLS = /** @type {const} */ ({
  synthetic: { label: "Synthetic, 48 in x 250 ft", width: 48, length: 250 * 12, headLap: 4, endLap: 6, rated: 1000 },
  felt15: { label: "#15 felt, 36 in x 144 ft", width: 36, length: 144 * 12, headLap: 2, endLap: 4, rated: 400 },
  felt30: { label: "#30 felt, 36 in x 72 ft", width: 36, length: 72 * 12, headLap: 2, endLap: 4, rated: 200 },
});
export const ICE = /** @type {const} */ ({ label: "Ice and water shield, 36 in x 66-2/3 ft", width: 36, length: 800, headLap: 3, endLap: 6, rated: 200 });
export const HIP_LAP = 6; // in, over each hip onto the next plane
export const MIN_REMNANT = 24; // in; shorter roll ends are thrown
export const INSIDE_WALL = 24; // in, ice shield past the exterior wall, measured level

const EPS = 1e-9;

/** Courses of a roll `width` with `headLap` to cover `depth` up the slope. @param {number} depth @param {number} width @param {number} headLap */
export function courseCount(depth, width, headLap) {
  if (!(depth > 0)) return 0;
  if (depth <= width + EPS) return 1;
  return 1 + Math.ceil((depth - width) / (width - headLap) - EPS);
}

/**
 * Course lengths, in inches, for every plane of a roof, `upTo` inches up the slope (the whole
 * slope when omitted).
 * @param {number} wFt @param {number} lenFt @param {number} pitch @param {"gable"|"hip"} shape
 * @param {{ width: number, headLap: number }} roll @param {number} [upTo] @param {number} [overhang]
 */
export function courses(wFt, lenFt, pitch, shape, roll, upTo, overhang = OVERHANG) {
  const out = [];
  for (const p of planesAt(wFt, lenFt, pitch, shape, overhang)) {
    const n = courseCount(Math.min(upTo ?? p.slope, p.slope), roll.width, roll.headLap);
    for (let c = 0; c < p.count; c++) for (let i = 0; i < n; i++) {
      const y = Math.min(i * (roll.width - roll.headLap), p.slope);
      const bottom = p.eave - 2 * p.shrink * y;
      if (bottom <= EPS) break;
      out.push(bottom + (p.shrink > 0 ? 2 * HIP_LAP : 0));
    }
  }
  return out;
}

/** The roof's planes with any overhang (shingle-bench.mjs's planes use 12 in). */
function planesAt(wFt, lenFt, pitch, shape, overhang) {
  if (overhang === OVERHANG) return planes(wFt, lenFt, pitch, shape);
  const w = wFt * 12, len = lenFt * 12, k = slopeFactor(pitch);
  const slope = (w / 2 + overhang) * k;
  if (shape === "gable") return [{ name: "side", eave: len + 2 * overhang, slope, shrink: 0, ref: 0, count: 2 }];
  return [
    { name: "side", eave: len + 2 * overhang, slope, shrink: 1 / k, ref: 0, count: 2 },
    { name: "end", eave: w + 2 * overhang, slope, shrink: 1 / k, ref: 0, count: 2 },
  ];
}

/**
 * Rolls to lay `lengths` in order: a remnant starts the next course, a join costs an end lap,
 * remnants under MIN_REMNANT are thrown.
 * @param {number[]} lengths @param {{ length: number, endLap: number }} roll
 */
export function rollsFor(lengths, roll) {
  let rolls = 0, left = 0, used = 0;
  for (const len of lengths) {
    let need = len, first = true;
    while (need > EPS) {
      if (left < MIN_REMNANT - EPS || (!first && left <= roll.endLap + EPS)) { rolls++; left = roll.length; }
      const take = Math.min(need, left);
      need -= take; left -= take; used += take;
      if (need > EPS) need += roll.endLap;
      first = false;
    }
  }
  return { rolls, used };
}

/** Surface of the roof in sq ft (eaves and rakes overhang included). */
export function surface(wFt, lenFt, pitch, shape, overhang = OVERHANG) {
  return planesAt(wFt, lenFt, pitch, shape, overhang).reduce((t, p) => t + planeArea(p) * p.count, 0);
}

/** The rule: area x waste / rated coverage, rounded up. @param {number} area @param {number} waste @param {number} rated */
export const ruleRolls = (area, waste, rated) => Math.ceil((area * waste) / rated - EPS);

/** roof.mjs's default waste: 10% on a gable, 15% on a hip. @param {"gable"|"hip"} shape */
export const ruleWaste = (shape) => (shape === "hip" ? 1.15 : 1.1);

/** Eave feet as roof.mjs measures them: both eaves of a gable, the whole perimeter at the eave edge of a hip. */
export function eaveFeet(wFt, lenFt, shape, overhang = OVERHANG) {
  return shape === "gable" ? (2 * (lenFt * 12 + 2 * overhang)) / 12 : (2 * lenFt * 12 + 2 * wFt * 12 + 8 * overhang) / 12;
}

/**
 * Ice and water shield on one roof: depth up the slope, courses, rolls laid, and the area rule
 * (eave feet x depth x 1.1 / 200, roof.mjs's count before 2026-11-29).
 */
export function ice(wFt, lenFt, pitch, shape, overhang = OVERHANG, roll = ICE) {
  const depth = (overhang + INSIDE_WALL) * slopeFactor(pitch);
  const n = courseCount(depth, roll.width, roll.headLap);
  const laid = rollsFor(courses(wFt, lenFt, pitch, shape, roll, depth, overhang), roll);
  const area = (eaveFeet(wFt, lenFt, shape, overhang) * depth) / 12;
  return { depth, courses: n, covered: n * roll.width - (n - 1) * roll.headLap, rolls: laid.rolls, areaRule: ruleRolls(area, 1.1, roll.rated), area };
}

/** Every roof: { w, len, pitch, gable: {...}, hip: {...} } with each roll type and the ice shield. */
export function table() {
  const rows = [];
  for (const pitch of PITCHES) for (const [w, len] of HOUSES) {
    /** @type {any} */
    const row = { w, len, pitch };
    for (const shape of /** @type {const} */ (["gable", "hip"])) {
      const area = surface(w, len, pitch, shape);
      /** @type {any} */
      const cell = { area, ice: ice(w, len, pitch, shape) };
      for (const [key, roll] of Object.entries(ROLLS)) {
        const laid = rollsFor(courses(w, len, pitch, shape, roll), roll);
        cell[key] = { rolls: laid.rolls, rule: ruleRolls(area, ruleWaste(shape), roll.rated), extra: laid.used * roll.width / 144 / area - 1 };
      }
      row[shape] = cell;
    }
    rows.push(row);
  }
  return rows;
}

/** Ice shield courses and depth by pitch and overhang (the same for every house). */
export function iceCourses(overhangs = [6, 12, 18, 24]) {
  return PITCHES.map((pitch) => ({ pitch, cells: overhangs.map((o) => { const d = (o + INSIDE_WALL) * slopeFactor(pitch); return { overhang: o, depth: d, courses: courseCount(d, ICE.width, ICE.headLap) }; }) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;
  const rows = table();
  for (const key of Object.keys(ROLLS)) {
    console.log(`\n${ROLLS[/** @type {keyof typeof ROLLS} */ (key)].label}: house | pitch | surface | gable rule | gable laid | hip rule | hip laid`);
    for (const r of rows) console.log(`${r.w} x ${r.len} | ${r.pitch}:12 | ${Math.round(r.gable.area)} | ${r.gable[key].rule} | ${r.gable[key].rolls} (${pct(r.gable[key].extra)}) | ${r.hip[key].rule} | ${r.hip[key].rolls} (${pct(r.hip[key].extra)})`);
    for (const shape of ["gable", "hip"]) {
      const d = rows.map((r) => r[shape][key].rule - r[shape][key].rolls), ex = rows.map((r) => r[shape][key].extra);
      console.log(`${shape}: rule minus laid ${Math.min(...d)} to ${Math.max(...d)}; short on ${d.filter((x) => x < 0).length}/${rows.length}; laid over surface ${pct(Math.min(...ex))} to ${pct(Math.max(...ex))}`);
    }
  }
  console.log("\nIce shield courses (36 in, 3 in lap) to reach 24 in inside the wall: pitch | overhang 6 / 12 / 18 / 24 in");
  for (const r of iceCourses()) console.log(`${r.pitch}:12 | ${r.cells.map((c) => `${c.depth.toFixed(1)} in -> ${c.courses}`).join(" | ")}`);
  console.log("\nIce shield, 12 in overhang: house | pitch | gable area rule | gable laid | hip area rule | hip laid");
  for (const r of rows) console.log(`${r.w} x ${r.len} | ${r.pitch}:12 | ${r.gable.ice.areaRule} | ${r.gable.ice.rolls} | ${r.hip.ice.areaRule} | ${r.hip.ice.rolls}`);
  for (const shape of ["gable", "hip"]) {
    const d = rows.map((r) => r[shape].ice.rolls - r[shape].ice.areaRule);
    console.log(`${shape}: laid minus area rule ${Math.min(...d)} to ${Math.max(...d)}; area rule short on ${d.filter((x) => x > 0).length}/${rows.length}`);
  }
}
