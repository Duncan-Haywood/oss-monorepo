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
      findings.push({
        rule: "INV-069",
        message: `Line ${index + 1}: unit "${raw}" (${field}) is not a UN/ECE Recommendation 20/21 code (EN 16931 BR-CL-23); the official rules reject it.`,
        fix: suggestion
          ? `Write the code ${suggestion} instead of "${raw}".`
          : "Use a UN/ECE code, for example C62 (piece), HUR (hour), MTK (square metre), MTR (metre) or LS (lump sum).",
        path: `/lines/${index}/${key}`,
      });
    }
  });
  return findings;
}
