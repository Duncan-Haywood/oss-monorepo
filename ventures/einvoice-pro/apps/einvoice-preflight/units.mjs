// Units of measure on invoice lines (BT-130, and BT-150 for a base quantity).
//
// INV-069 (2026-11-29): EN 16931 BR-CL-23 accepts only UN/ECE Recommendation 20/21 codes
// (HUR for an hour, MTK for a square metre, LS for a lump sum). A trade business that writes its
// paper abbreviations into the file ("Std", "m2", "qm", "lfm", "psch") is rejected by the official
// rules; before this the built-in checks said nothing (handwerker-bench.mjs). The fix names the
// code when the abbreviation is a known one.
//
// UNIT_ALIASES is also how the creator (generate.mjs) reads the unit a person typed.
import { UNIT_CODE_LIST } from "./unit-codes-data.mjs";
import { expectedLineNet } from "./linenet.mjs";
import { parseDecimal, roundHalfUpToCents } from "./numbers.mjs";

export const UNIT_CODES = new Set(UNIT_CODE_LIST.split(/\s+/).filter(Boolean));

export const UNIT_ALIASES = {
  piece: "C62", pieces: "C62", pcs: "C62", unit: "C62", units: "C62", item: "C62",
  hour: "HUR", hours: "HUR", h: "HUR", hr: "HUR",
  day: "DAY", days: "DAY", month: "MON", months: "MON", week: "WEE", weeks: "WEE", year: "ANN",
  kg: "KGM", l: "LTR", m: "MTR", m2: "MTK", km: "KMT", set: "SET", flat: "C62", "flat rate": "C62",
  // As trades write them on paper (e-rechnung-handwerker.html): without these the German and French
  // creators refused "Std", "m²", "lfm" or "pauschal". "lump sum" is UN/ECE LS.
  "m²": "MTK", qm: "MTK", m3: "MTQ", "m³": "MTQ", cbm: "MTQ", t: "TNE", tonne: "TNE", tonnes: "TNE",
  lfm: "MTR", lfdm: "MTR", "lfd. m": "MTR", meter: "MTR", "mètre": "MTR",
  std: "HUR", "std.": "HUR", stunde: "HUR", stunden: "HUR", heure: "HUR", heures: "HUR",
  stk: "C62", "stk.": "C62", "stück": "C62", "pièce": "C62", "pièces": "C62",
  tag: "DAY", tage: "DAY", jour: "DAY", jours: "DAY", monat: "MON", mois: "MON",
  pauschal: "LS", pauschale: "LS", psch: "LS", "psch.": "LS", pschl: "LS", forfait: "LS", "lump sum": "LS",
  // As French trades write them on a devis or a situation (facture-electronique-btp.html, 2026-11-30):
  // "ens" for an ensemble, "fft" for a forfait, "m.l." for a mètre linéaire ("u" is in AMBIGUOUS_UNITS).
  ens: "SET", "ens.": "SET", ensemble: "SET", "unité": "C62", "unités": "C62",
  fft: "LS", ft: "LS", forf: "LS", "forf.": "LS", "m.l.": "MTR", "mètre linéaire": "MTR", "mètres linéaires": "MTR",
  j: "DAY", "mètres": "MTR",
  // As Belgian and Dutch trades write them (e-factuur-bouw-medecontractant.html, 2026-11-30): "uur"
  // for an hour, "st" for a piece, "lm" (lopende meter) is UN/ECE LM. "u" moved to AMBIGUOUS_UNITS:
  // a French "unité" and a Dutch "uur" share it, and the creator wrote 32 "u" of labour as 32 pieces.
  uur: "HUR", uren: "HUR", st: "C62", "st.": "C62", stuk: "C62", stuks: "C62",
  dag: "DAY", dagen: "DAY", maand: "MON", "lopende meter": "LM", "strekkende meter": "MTR",
};

/**
 * Abbreviations with two common meanings, which the creator will not guess: "ml" is a mètre
 * linéaire on a French building invoice and a millilitre everywhere else.
 */
export const AMBIGUOUS_UNITS = {
  ml: { codes: ["MTR", "MLT"], en: "MTR if it is a linear metre (mètre linéaire), MLT if it is a millilitre", fr: "MTR s'il s'agit de mètres linéaires, MLT s'il s'agit de millilitres" },
  // "u" is a unité (piece) in French and an uur (hour) in Dutch; Belgian invoices use both.
  u: { codes: ["C62", "HUR"], en: "C62 if it is a unit or piece (unité), HUR if it is an hour (uur)", fr: "C62 s'il s'agit d'unités, HUR s'il s'agit d'heures (« u » pour uur en néerlandais)" },
  "u.": { codes: ["C62", "HUR"], en: "C62 if it is a unit or piece (unité), HUR if it is an hour (uur)", fr: "C62 s'il s'agit d'unités, HUR s'il s'agit d'heures (« u » pour uur en néerlandais)" },
};

/** The UN/ECE code for a unit a person wrote ("Std" → HUR), or "" when it is not one we know. */
export function suggestUnitCode(raw) {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!t) return "";
  if (Object.hasOwn(UNIT_ALIASES, t.toLowerCase())) return UNIT_ALIASES[t.toLowerCase()];
  return UNIT_CODES.has(t.toUpperCase()) ? t.toUpperCase() : "";
}

/** INV-069 findings for line units (unit_code, base_quantity_unit) outside BR-CL-23's list. */
export function inspectUnitCodes(invoice) {
  if (!invoice || typeof invoice !== "object" || !Array.isArray(invoice.lines)) return [];
  const findings = [];
  invoice.lines.forEach((line, index) => {
    if (!line || typeof line !== "object") return;
    for (const [key, field] of [["unit_code", "BT-130"], ["base_quantity_unit", "BT-150"]]) {
      const raw = line[key];
      if (typeof raw !== "string") continue;
      // BR-CL-23 compares the code as written (no spaces inside), so "hur" is rejected like "Std".
      if (UNIT_CODES.has(raw.trim())) continue;
      const suggestion = suggestUnitCode(raw);
      const ambiguous = Object.hasOwn(AMBIGUOUS_UNITS, raw.trim().toLowerCase()) ? AMBIGUOUS_UNITS[raw.trim().toLowerCase()] : null;
      findings.push({
        rule: "INV-069",
        message: `Line ${index + 1}: unit "${raw}" (${field}) is not a UN/ECE Recommendation 20/21 code (EN 16931 BR-CL-23); the official rules reject it.`,
        fix: suggestion
          ? `Write the code ${suggestion} instead of "${raw}".`
          : ambiguous
          ? `Write ${ambiguous.en}, instead of "${raw}".`
          : "Use a UN/ECE code, for example C62 (piece), HUR (hour), MTK (square metre), MTR (metre) or LS (lump sum).",
        path: `/lines/${index}/${key}`,
      });
    }
  });
  return findings;
}

// INV-081 (2026-12-02): a price for more than one unit (BT-149 base quantity, "12,50 € je 100
// Stück") that the line does not use. No official XRechnung or EN 16931 rule recomputes a line's
// net from quantity, price and base quantity, and this checker accepts a net written as quantity
// times price even when a base quantity is stated (the official CII example 8 does that;
// linenet.mjs, acceptedLineNet). So a per-piece price with a stray base quantity of 100, or a
// base quantity in another unit than the quantity (BT-150 vs BT-130), passed every rule
// (preiseinheit-bench.mjs). Both are warnings: the file may be meant that way, the buyer's
// software will read it the other way.
export function inspectBaseQuantity(invoice) {
  if (!invoice || typeof invoice !== "object" || !Array.isArray(invoice.lines)) return [];
  const findings = [];
  invoice.lines.forEach((line, index) => {
    if (!line || typeof line !== "object") return;
    const base = parseDecimal(line.price_base_quantity);
    if (base === null || base <= 0 || base === 1) return;
    const n = index + 1;
    const net = parseDecimal(line.net);
    const scaled = expectedLineNet(line);
    const unscaled = expectedLineNet(line, false);
    if (net !== null && scaled !== null && scaled !== unscaled && roundHalfUpToCents(net) === unscaled) {
      findings.push({
        rule: "INV-081",
        message: `Line ${n}: the price is for ${base} units (base quantity, BT-149), but the line net ${unscaled.toFixed(2)} is quantity times price as if it were for one unit; read with the base quantity it is ${scaled.toFixed(2)}.`,
        fix: `If the price is per single unit, remove the base quantity. If it is per ${base} units, set the line net to ${scaled.toFixed(2)} and correct the totals.`,
        path: `/lines/${index}/price_base_quantity`,
        severity: "warning",
      });
    }
    const unit = typeof line.unit_code === "string" ? line.unit_code.trim() : "";
    const baseUnit = typeof line.base_quantity_unit === "string" ? line.base_quantity_unit.trim() : "";
    if (unit && baseUnit && unit !== baseUnit) {
      findings.push({
        rule: "INV-081",
        message: `Line ${n}: the quantity is in ${unit} (BT-130) but the price is per ${base} ${baseUnit} (BT-150); EN 16931 reads the price as per the quantity's unit, so the units should be the same.`,
        fix: `Write the base quantity's unit as ${unit}, or invoice the quantity in ${baseUnit}.`,
        path: `/lines/${index}/base_quantity_unit`,
        severity: "warning",
      });
    }
  });
  return findings;
}
