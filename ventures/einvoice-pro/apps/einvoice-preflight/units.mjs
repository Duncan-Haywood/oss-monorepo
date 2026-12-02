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
  // As German wholesalers, shops and their ERP exports write goods and packages
  // (e-rechnung-mengeneinheit.html, 2026-12-02): before this the creator refused "Karton", "Paar"
  // or "Liter". Package words take the UN/ECE Recommendation 21 code with its X prefix (XCT carton,
  // XPX pallet); two-letter package codes such as CT, PK and RO are not on BR-CL-23's list.
  karton: "XCT", kartons: "XCT", krt: "XCT", "krt.": "XCT", "ktn.": "XCT",
  paar: "PR", pack: "XPK", packung: "XPK", packungen: "XPK", pck: "XPK", "pck.": "XPK", pkg: "XPK",
  palette: "XPX", paletten: "XPX", rolle: "XRO", rollen: "XRO", rl: "XRO", "rl.": "XRO",
  flasche: "XBO", flaschen: "XBO", "fl.": "XBO", beutel: "XBG", sack: "XSA", "säcke": "XSA",
  eimer: "XBJ", tube: "XTU", tuben: "XTU", fass: "XBA", "fässer": "XBA", kanister: "XCI",
  bund: "XBE", dose: "XCX", dosen: "XCX", kiste: "XCR", kisten: "XCR",
  liter: "LTR", ltr: "LTR", gramm: "GRM", g: "GRM", kilogramm: "KGM", kilo: "KGM",
  cm: "CMT", mm: "MMT", dutzend: "DZN", satz: "SET",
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
  // German abbreviations that are also a valid UN/ECE code for something else (names as in
  // LOOKALIKE_UNITS below): the creator took "Pal" as PAL and wrote a pallet as a pascal.
  pal: { codes: ["XPX", "PAL"], en: "XPX if it is a pallet (Palette); PAL is the code for pascal", fr: "XPX s'il s'agit d'une palette ; PAL est le code du pascal" },
  ktn: { codes: ["XCT", "KTN"], en: "XCT if it is a carton (Karton); KTN is the code for kilotonne", fr: "XCT s'il s'agit d'un carton ; KTN est le code de la kilotonne" },
  fl: { codes: ["XBO", "FL"], en: "XBO if it is a bottle (Flasche); FL is the code for flake ton", fr: "XBO s'il s'agit d'une bouteille ; FL est le code de la « flake ton »" },
};

/**
 * Valid codes (BR-CL-23 accepts them) that read like a German abbreviation for something else.
 * Names: UN/ECE Recommendations 20 and 21 as the MIT npm package un-ece-recommendation 0.1.1
 * lists them (REC_20_3, REC_21_3). INV-080 warns on these; it cannot know which was meant.
 */
export const LOOKALIKE_UNITS = {
  PAL: { name: "pascal", word: "Pal. (Palette, pallet)", meant: "XPX" },
  KTN: { name: "kilotonne", word: "Ktn. (Karton, carton)", meant: "XCT" },
  FL: { name: "flake ton", word: "Fl. (Flasche, bottle)", meant: "XBO" },
  STK: { name: "stick, cigarette", word: "Stk. (Stück, piece)", meant: "C62 or H87" },
};

/** The UN/ECE code for a unit a person wrote ("Std" → HUR), or "" when it is not one we know. */
export function suggestUnitCode(raw) {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!t) return "";
  if (Object.hasOwn(UNIT_ALIASES, t.toLowerCase())) return UNIT_ALIASES[t.toLowerCase()];
  if (Object.hasOwn(AMBIGUOUS_UNITS, t.toLowerCase())) return "";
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

/** INV-080 (a warning): a line unit that is a valid code but reads like a German abbreviation. */
export function inspectLookalikeUnitCodes(invoice) {
  if (!invoice || typeof invoice !== "object" || !Array.isArray(invoice.lines)) return [];
  const findings = [];
  invoice.lines.forEach((line, index) => {
    if (!line || typeof line !== "object") return;
    for (const [key, field] of [["unit_code", "BT-130"], ["base_quantity_unit", "BT-150"]]) {
      const raw = typeof line[key] === "string" ? line[key].trim() : "";
      if (!Object.hasOwn(LOOKALIKE_UNITS, raw)) continue;
      const l = LOOKALIKE_UNITS[raw];
      findings.push({
        rule: "INV-080",
        severity: "warning",
        message: `Line ${index + 1}: unit ${raw} (${field}) is the UN/ECE code for ${l.name}. The official rules accept it, but it reads like the abbreviation ${l.word}.`,
        fix: `If the line is counted in that unit, write ${l.meant}; keep ${raw} only if you really mean ${l.name}.`,
        path: `/lines/${index}/${key}`,
      });
    }
  });
  return findings;
}
