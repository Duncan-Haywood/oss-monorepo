// Petal & Wing: UK selling rules for jewelry (pure logic, browser and Node).
//
// - Ring sizes: UK letter sizes (A to Z, with halves) and their US equivalents,
//   by inside diameter. Size charts differ by a fraction of a size between
//   makers, so every conversion is labelled approximate.
// - Prices: the catalogue is costed in US dollars (jewelry/costs.json). The
//   store shows pounds at a planning exchange rate set in config.json
//   (`gbpPerUsd`, with the date it was set). Every price stays a planning
//   estimate until a maker quotes in writing.
// - Hallmarking: under the Hallmarking Act 1973 an article sold in the UK as
//   silver, gold, platinum or palladium must carry a UK Assay Office hallmark
//   unless it weighs under the exemption weight for its metal. needsHallmark()
//   applies those weights to a piece's metal weight.
// - Cancellation: the Consumer Contracts Regulations 2013 give a 14-day right
//   to cancel a distance sale, except for goods made to the consumer's
//   specifications or clearly personalised. cancellation() says which applies
//   to a configured line. The store's terms are drafts awaiting legal review.

// ---------- ring sizes ----------

// UK letters A..Z. Inside diameter (mm) runs about 12.04 (A) to 21.68 (Z),
// roughly 0.3856 mm per letter (a half size is half of that).
export const UK_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const UK_D0 = 12.04;
const UK_STEP = (21.68 - 12.04) / 25;
// US: inside diameter = 11.63 + 0.8128 * size (the formula jewelry/src/build.py uses).
const US_D0 = 11.63;
const US_STEP = 0.8128;

const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

/** Every UK size from A to Z, with halves: ['A', 'A½', 'B', ... 'Z']. */
export function ukSizes(from = 'F', to = 'Z') {
  const a = UK_LETTERS.indexOf(from);
  const b = UK_LETTERS.indexOf(to);
  const out = [];
  for (let i = Math.max(0, a); i <= Math.min(25, b); i++) {
    out.push(UK_LETTERS[i]);
    if (i < Math.min(25, b)) out.push(`${UK_LETTERS[i]}½`);
  }
  return out;
}

/** Index of a UK size in half steps from A (A = 0, A½ = 0.5, B = 1), or NaN. */
export function ukIndex(size) {
  const m = /^([A-Z])(½|1\/2|\.5)?$/.exec(String(size || '').trim().toUpperCase());
  if (!m) return NaN;
  return UK_LETTERS.indexOf(m[1]) + (m[2] ? 0.5 : 0);
}

/** Inside diameter in mm for a UK size, or NaN. */
export function ukDiameter(size) {
  const i = ukIndex(size);
  return Number.isNaN(i) ? NaN : round(UK_D0 + i * UK_STEP);
}

/** Inside circumference in mm for a UK size, or NaN. */
export function ukCircumference(size) {
  const d = ukDiameter(size);
  return Number.isNaN(d) ? NaN : round(Math.PI * d, 1);
}

/** Nearest US size (quarter steps) for a UK size, or NaN. */
export function ukToUs(size) {
  const d = ukDiameter(size);
  if (Number.isNaN(d)) return NaN;
  return Math.round(((d - US_D0) / US_STEP) * 4) / 4;
}

/** Nearest UK size (half steps) for a US size, or ''. */
export function usToUk(us) {
  const n = Number(us);
  if (!Number.isFinite(n)) return '';
  const d = US_D0 + n * US_STEP;
  const half = Math.round(((d - UK_D0) / UK_STEP) * 2) / 2;
  if (half < 0 || half > 25) return '';
  return UK_LETTERS[Math.floor(half)] + (half % 1 ? '½' : '');
}

/** Nearest UK size for an inside circumference in mm (a string or thread round the finger), or ''. */
export function ukFromCircumference(mm) {
  const n = Number(mm);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = n / Math.PI;
  const half = Math.round(((d - UK_D0) / UK_STEP) * 2) / 2;
  if (half < 0 || half > 25) return '';
  return UK_LETTERS[Math.floor(half)] + (half % 1 ? '½' : '');
}

// ---------- money ----------

/** Pounds from dollars at the configured planning rate, rounded up to a whole pound. */
export function toGbp(usd, gbpPerUsd) {
  const u = Number(usd);
  const r = Number(gbpPerUsd);
  if (!Number.isFinite(u) || !Number.isFinite(r) || r <= 0) return NaN;
  return Math.ceil(u * r);
}

/** "£1,234" (whole pounds) or "£12.50". */
export function formatGbp(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '';
  const whole = Math.abs(v - Math.round(v)) < 0.005;
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency: 'GBP', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2,
  }).format(v);
}

/** Money in the store's display currency: GBP when config.currency is 'GBP' and a rate is set, else USD. */
export function displayMoney(usd, config = {}) {
  if (config && config.currency === 'GBP') {
    const g = toGbp(usd, config.gbpPerUsd);
    if (Number.isFinite(g)) return formatGbp(g);
  }
  const v = Number(usd);
  if (!Number.isFinite(v)) return '';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Math.ceil(v));
}

// ---------- hallmarking ----------

/** Hallmarking Act 1973 exemption weights in grams (article weight below which no hallmark is needed). */
export const HALLMARK_EXEMPT_G = { silver: 7.78, gold: 1.0, platinum: 0.5, palladium: 1.0 };

/** The precious metal group a store metal key belongs to. */
export function metalGroup(metalKey) {
  const k = String(metalKey || '').toLowerCase();
  if (k.includes('platinum')) return 'platinum';
  if (k.includes('palladium')) return 'palladium';
  if (k.includes('silver') || k === 'sterling' || k === '925') return 'silver';
  if (k.includes('gold') || ['yellow', 'rose', 'white', '9k', '14k', '18k'].some((g) => k.includes(g))) return 'gold';
  return '';
}

/**
 * Whether a piece needs a UK hallmark. Gold-plated silver (vermeil) is hallmarked as silver.
 * Returns {needed, group, exemptBelowG} or {needed: null} when the metal is unknown.
 */
export function needsHallmark(metalKey, grams, { plated = false } = {}) {
  const group = plated ? 'silver' : metalGroup(metalKey);
  const g = Number(grams);
  if (!group || !Number.isFinite(g)) return { needed: null, group, exemptBelowG: HALLMARK_EXEMPT_G[group] ?? null };
  return { needed: g >= HALLMARK_EXEMPT_G[group], group, exemptBelowG: HALLMARK_EXEMPT_G[group] };
}

// ---------- cancellation ----------

/**
 * Which cancellation rule applies to a jewelry line.
 * Personalised (an engraving, a size outside the standard range, or a change to the design)
 * -> no change-of-mind cancellation; otherwise the 14-day right applies.
 */
export function cancellation(line = {}) {
  const o = (line && line.options) || {};
  const personalised = Boolean((o.engraving && String(o.engraving).trim()) || o.customSize || o.designChange);
  return personalised
    ? { days: 0, rule: 'personalised', text: 'Personalised to you, so it cannot be cancelled for change of mind. Faults and fit problems are always covered.' }
    : { days: 14, rule: 'standard', text: 'You can cancel within 14 days of delivery for any reason and return it unworn.' };
}

// ---------- engraving ----------

export const ENGRAVING_MAX = 20;

/** Clean an engraving: letters, digits, spaces and & . , ' - ♥ only; at most ENGRAVING_MAX characters. */
export function cleanEngraving(text) {
  return String(text || '')
    .replace(/[^\p{L}\p{N} &.,'♥-]/gu, '')
    .replace(/\s+/g, ' ')
    .trimStart()
    .slice(0, ENGRAVING_MAX);
}
