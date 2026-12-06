// @ts-check
// How many joist hangers does a floor opening or a deck take? The floor engine (floor.mjs) hangs every tail
// joist from the opening's header at the end that meets it (one single hanger) and each doubled header from its
// trimmers at both ends (a double hanger per end, four per opening). The deck engine (deck.mjs) hangs every joist
// from the ledger (one per joist line) or, freestanding, from both rims (two).
//
// Three measurements, all on generated floors and decks, not real plans:
//  1. Openings 24 to 72 in wide (an inch at a time) and 120 in long, in the front span of a 40 x 24 ft floor
//     of 2x10 with a beam at mid-depth, slid across the joist layout an inch at a time over one spacing
//     (16 positions at 16 in, 12 at 12 in, 24 at 24 in): the hanger count at each position, against the two
//     rules people use, 4 + 2 x (width / spacing) rounded down, and the same rounded up.
//  2. The usual stairwell widths (36, 42 and 48 in) at 16 and 24 in: the fewest and most hangers over the
//     positions, and on how many positions each count comes up.
//  3. Decks 8 to 24 ft wide at 12, 16 and 24 in, attached (ledger) and freestanding: hangers against
//     width / spacing, rounded up, plus one.
//
//   node joist-hanger-bench.mjs     # prints the figures quoted on how-many-joist-hangers.html
import { layoutFloor } from "./floor.mjs";
import { layoutDeck } from "./deck.mjs";
import { samplePlan } from "./engine.mjs";
import { pathToFileURL } from "node:url";

export const SPACINGS = /** @type {const} */ ([12, 16, 24]);
export const WIDTHS = Array.from({ length: 49 }, (_, i) => 24 + i); // 24..72 in
export const STAIRS = /** @type {const} */ ([36, 42, 48]);
/** The opening's left edge starts 8 ft in and slides one spacing, an inch at a time. */
export const X0 = 96;
export const DECK_WIDTHS = Array.from({ length: 17 }, (_, i) => 8 + i); // 8..24 ft

const plan = samplePlan();

/** The rounded-down rule. @param {number} w @param {number} s */
export const ruleDown = (w, s) => 4 + 2 * Math.floor(w / s + 1e-9);
/** The rounded-up rule. @param {number} w @param {number} s */
export const ruleUp = (w, s) => 4 + 2 * Math.ceil(w / s - 1e-9);

/**
 * One opening in the front span of a 40 x 24 ft floor, laid out by the engine.
 * @param {number} width clear width across the joists, in @param {number} x left edge, in @param {number} spacing
 */
export function openingHangers(width, x, spacing) {
  const f = { id: "Floor", width: 480, depth: 288, joist: "2x10", spacing, rim: true, beam: 144, openings: [{ x, y: 18, width, depth: 120 }] };
  const l = /** @type {any} */ (layoutFloor(f, plan));
  if (!l.ok) throw new Error(l.errors.join("; "));
  return { singles: l.hangers.singles, doubles: l.hangers.doubles, count: l.hangers.count, tails: l.joists.filter((/** @type {any} */ j) => j.tail).length, clear: l.openings[0].clearWidth };
}

/** Every width at every position at one spacing, against both rules. @param {number} spacing */
export function sweep(spacing) {
  let cases = 0, down = 0, up = 0, either = 0, neither = 0, varies = 0;
  /** @type {Set<number>} */
  const spreads = new Set();
  for (const w of WIDTHS) {
    const counts = [];
    for (let k = 0; k < spacing; k++) {
      const c = openingHangers(w, X0 + k, spacing).count;
      counts.push(c);
      cases++;
      const d = c === ruleDown(w, spacing), u = c === ruleUp(w, spacing);
      if (d) down++;
      if (u) up++;
      if (d || u) either++; else neither++;
    }
    const spread = Math.max(...counts) - Math.min(...counts);
    spreads.add(spread);
    if (spread) varies++;
  }
  return { spacing, widths: WIDTHS.length, positions: spacing, cases, down, up, either, neither, varies, maxSpread: Math.max(...spreads) };
}

/** One stairwell width over every position at one spacing: the counts and how often each comes up. @param {number} width @param {number} spacing */
export function stair(width, spacing) {
  /** @type {Record<number, number>} */
  const tally = {};
  /** @type {Record<number, number[]>} framed clear width (between the trimmers) at each count */
  const clear = {};
  for (let k = 0; k < spacing; k++) {
    const o = openingHangers(width, X0 + k, spacing), c = o.count;
    tally[c] = (tally[c] || 0) + 1;
    (clear[c] ||= []).push(o.clear);
  }
  for (const c of Object.keys(clear)) clear[Number(c)] = [Math.min(...clear[Number(c)]), Math.max(...clear[Number(c)])];
  const counts = Object.keys(tally).map(Number).sort((a, b) => a - b);
  return { width, spacing, positions: spacing, clear, min: counts[0], max: counts[counts.length - 1], tally, down: ruleDown(width, spacing), up: ruleUp(width, spacing) };
}

/** Deck joist hangers, attached and freestanding. @param {number} wFt @param {number} spacing */
export function deckHangers(wFt, spacing) {
  const base = { id: "Deck", width: wFt * 12, depth: 120, height: 36, joist: "2x8", spacing, beam: "2x10", beamPlies: 2, overhang: 12, postSize: "6x6" };
  const get = (/** @type {any} */ l) => { if (!l.ok) throw new Error(l.errors.join("; ")); return l.hardware.find((/** @type {any} */ h) => h.item === "joist hanger").qty; };
  const attached = get(layoutDeck(base)), free = get(layoutDeck({ ...base, freestanding: true }));
  return { wFt, spacing, attached, freestanding: free, rule: Math.ceil((wFt * 12) / spacing - 1e-9) + 1 };
}

/** Every deck width at every spacing. */
export function decks() {
  return SPACINGS.flatMap((s) => DECK_WIDTHS.map((w) => deckHangers(w, s)));
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  for (const s of SPACINGS) console.log(JSON.stringify(sweep(s)));
  for (const s of [16, 24]) for (const w of STAIRS) console.log(JSON.stringify(stair(w, s)));
  const ds = decks();
  for (const s of SPACINGS) {
    const at = ds.filter((d) => d.spacing === s);
    console.log(`deck @${s}: rule matches ${at.filter((d) => d.attached === d.rule).length}/${at.length}; freestanding always 2x: ${at.every((d) => d.freestanding === 2 * d.attached)}; ${at.map((d) => `${d.wFt}ft ${d.attached}/${d.rule}`).join(", ")}`);
  }
}
