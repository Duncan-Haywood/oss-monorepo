// A number given as text ("12") passes a `>=` range check by coercion and then
// misbehaves later. These settings validators call this first.
/** @param {any} d @param {string[]} keys @returns {string[]} */
export function textNumberErrors(d, keys) {
  const e = [];
  // A missing or non-object settings value has no fields to check; callers refuse it themselves.
  if (d === null || typeof d !== "object") return e;
  for (const k of keys) {
    if (d[k] == null) continue;
    if (typeof d[k] !== "number" || !Number.isFinite(d[k])) e.push(`${k} must be a number.`);
    // A price below 0 gave a negative cost line; 1e9 is a guard limit, not a price rule.
    else if (/price$/i.test(k) && (d[k] < 0 || d[k] > 1e9)) e.push(`${k} must be from 0 to 1,000,000,000.`);
  }
  return e;
}

// A typed sheathing sheet (roof or floor `sheet`). A width or length of 0 or below looped forever cutting
// courses (red team 2026-12-01: `sheet: { length: 0 }` hung the roof and floor takeoffs), and a price typed
// as text or below 0 went straight into the cost lines. Sizes follow the outline roof's rule (positive, at
// most 96 by 192 in) with a 12 in floor so a typo such as 0.5 cannot ask for millions of sheets.
/** @param {any} sheet @param {string} what e.g. "Roof" @returns {string[]} */
export function sheetSettingErrors(sheet, what) {
  if (sheet == null) return [];
  if (typeof sheet !== "object" || Array.isArray(sheet)) return [`${what} sheet settings are an object.`];
  const e = [];
  const num = (/** @type {string} */ k, /** @type {number} */ lo, /** @type {number} */ hi, /** @type {string} */ rule) => {
    const v = sheet[k];
    if (v != null && !(typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi)) e.push(`${what} sheet ${k} (sheet.${k}) must be ${rule}.`);
  };
  num("width", 12, 96, "a number from 12 to 96 inches");
  num("length", 12, 192, "a number from 12 to 192 inches");
  num("kerf", 0, 1, "a number from 0 to 1 inch");
  for (const k of ["price", "clipPrice", "blockedJointPrice"]) num(k, 0, 1e9, "a number from 0 to 1,000,000,000");
  num("edgeNailSpacing", 1, 48, "a number from 1 to 48 inches");
  num("fieldNailSpacing", 1, 48, "a number from 1 to 48 inches");
  num("nailBox", 0, 1e6, "a number of nails per box (0 for none)");
  if (sheet.clips != null && typeof sheet.clips !== "boolean") e.push(`${what} sheet clips (sheet.clips) must be true or false.`);
  return e;
}
